CREATE TABLE IF NOT EXISTS delivery_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  origin_street text NOT NULL DEFAULT 'Karlsstraße',
  origin_house_number text NOT NULL DEFAULT '',
  origin_postal_code text NOT NULL DEFAULT '89073',
  origin_city text NOT NULL DEFAULT 'Ulm',
  origin_latitude double precision,
  origin_longitude double precision,
  radius_km numeric(6,2) NOT NULL DEFAULT 5.00 CHECK (radius_km BETWEEN 0.1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((origin_latitude IS NULL) = (origin_longitude IS NULL)),
  CHECK (origin_latitude IS NULL OR origin_latitude BETWEEN -90 AND 90),
  CHECK (origin_longitude IS NULL OR origin_longitude BETWEEN -180 AND 180)
);

INSERT INTO delivery_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS delivery_area_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_type text NOT NULL CHECK (rule_type IN ('allow', 'exclude')),
  target_type text NOT NULL CHECK (target_type IN ('city', 'postal_code')),
  target_value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(trim(target_value)) BETWEEN 2 AND 80),
  CHECK (target_type <> 'postal_code' OR target_value ~ '^\d{5}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_area_rules_unique
  ON delivery_area_rules (rule_type, target_type, lower(trim(target_value)));

CREATE TABLE IF NOT EXISTS delivery_address_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  street text NOT NULL,
  house_number text NOT NULL,
  postal_code text NOT NULL,
  city text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  is_allowed boolean NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_checks_address
  ON delivery_address_checks (lower(trim(street)), lower(trim(house_number)), postal_code, lower(trim(city)), checked_at DESC);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS first_name text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_name text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS street text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS house_number text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS postal_code text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT '';

UPDATE profiles
SET first_name = COALESCE(NULLIF(first_name, ''), split_part(trim(full_name), ' ', 1)),
    last_name = COALESCE(NULLIF(last_name, ''), NULLIF(substr(trim(full_name), length(split_part(trim(full_name), ' ', 1)) + 2), ''))
WHERE full_name <> '';

ALTER TABLE orders ADD COLUMN IF NOT EXISTS address_street text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS address_house_number text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS postal_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS city text;

ALTER TABLE delivery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_area_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_address_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON delivery_address_checks FROM anon, authenticated;

DROP POLICY IF EXISTS "admins_manage_delivery_settings" ON delivery_settings;
CREATE POLICY "admins_manage_delivery_settings" ON delivery_settings FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "admins_manage_delivery_area_rules" ON delivery_area_rules;
CREATE POLICY "admins_manage_delivery_area_rules" ON delivery_area_rules FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

CREATE OR REPLACE FUNCTION delivery_location_allowed(
  p_city text,
  p_postal_code text,
  p_latitude double precision,
  p_longitude double precision
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings delivery_settings%ROWTYPE;
  v_distance_km double precision;
BEGIN
  IF EXISTS (
    SELECT 1 FROM delivery_area_rules
    WHERE rule_type = 'exclude'
      AND ((target_type = 'postal_code' AND target_value = p_postal_code)
        OR (target_type = 'city' AND lower(trim(target_value)) = lower(trim(p_city))))
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM delivery_area_rules
    WHERE rule_type = 'allow'
      AND ((target_type = 'postal_code' AND target_value = p_postal_code)
        OR (target_type = 'city' AND lower(trim(target_value)) = lower(trim(p_city))))
  ) THEN
    RETURN true;
  END IF;

  SELECT * INTO v_settings FROM delivery_settings WHERE id = 1;
  IF NOT FOUND OR v_settings.origin_latitude IS NULL OR v_settings.origin_longitude IS NULL THEN
    RETURN false;
  END IF;

  v_distance_km := 6371 * 2 * asin(sqrt(least(1,
    power(sin(radians(p_latitude - v_settings.origin_latitude) / 2), 2) +
    cos(radians(v_settings.origin_latitude)) * cos(radians(p_latitude)) *
    power(sin(radians(p_longitude - v_settings.origin_longitude) / 2), 2)
  )));
  RETURN v_distance_km <= v_settings.radius_km;
END;
$$;

REVOKE ALL ON FUNCTION delivery_location_allowed(text, text, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delivery_location_allowed(text, text, double precision, double precision) TO service_role;

CREATE OR REPLACE FUNCTION store_delivery_address_check(
  p_street text,
  p_house_number text,
  p_postal_code text,
  p_city text,
  p_latitude double precision,
  p_longitude double precision
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_check delivery_address_checks%ROWTYPE;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Nicht autorisiert.';
  END IF;
  IF p_street !~ '^[[:alpha:]][[:alpha:] .''-]*[[:alpha:]]$'
    OR p_house_number !~ '^\d{1,5}([A-Za-z]|/\d{1,5}[A-Za-z]?|-\d{1,5}[A-Za-z]?)?$'
    OR p_postal_code !~ '^\d{5}$'
    OR p_city !~ '^[[:alpha:]][[:alpha:] ''-]*[[:alpha:]]$'
    OR p_latitude NOT BETWEEN -90 AND 90
    OR p_longitude NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Ungültige Adressdaten.';
  END IF;

  INSERT INTO delivery_address_checks (street, house_number, postal_code, city, latitude, longitude, is_allowed)
  VALUES (
    trim(p_street), trim(p_house_number), p_postal_code, trim(p_city), p_latitude, p_longitude,
    delivery_location_allowed(trim(p_city), p_postal_code, p_latitude, p_longitude)
  )
  RETURNING * INTO v_check;

  RETURN jsonb_build_object('id', v_check.id, 'is_allowed', v_check.is_allowed);
END;
$$;

REVOKE ALL ON FUNCTION store_delivery_address_check(text, text, text, text, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION store_delivery_address_check(text, text, text, text, double precision, double precision) TO service_role;

CREATE OR REPLACE FUNCTION validate_delivery_address_check(
  p_check_id uuid,
  p_street text,
  p_house_number text,
  p_postal_code text,
  p_city text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM delivery_address_checks c
    WHERE c.id = p_check_id
      AND c.checked_at > now() - interval '30 minutes'
      AND lower(trim(c.street)) = lower(trim(p_street))
      AND lower(trim(c.house_number)) = lower(trim(p_house_number))
      AND c.postal_code = p_postal_code
      AND lower(trim(c.city)) = lower(trim(p_city))
      AND c.is_allowed
      AND delivery_location_allowed(c.city, c.postal_code, c.latitude, c.longitude)
  );
$$;

REVOKE ALL ON FUNCTION validate_delivery_address_check(uuid, text, text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION admin_save_delivery_settings(
  p_origin_street text,
  p_origin_house_number text,
  p_origin_postal_code text,
  p_origin_city text,
  p_origin_latitude double precision,
  p_origin_longitude double precision,
  p_radius_km numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Admin-Berechtigung.';
  END IF;
  IF p_origin_street !~ '^[[:alpha:]][[:alpha:] .''-]*[[:alpha:]]$'
    OR (p_origin_house_number <> '' AND p_origin_house_number !~ '^\d{1,5}([A-Za-z]|/\d{1,5}[A-Za-z]?|-\d{1,5}[A-Za-z]?)?$')
    OR p_origin_postal_code !~ '^\d{5}$'
    OR p_origin_city !~ '^[[:alpha:]][[:alpha:] ''-]*[[:alpha:]]$'
    OR p_origin_latitude NOT BETWEEN -90 AND 90
    OR p_origin_longitude NOT BETWEEN -180 AND 180
    OR p_radius_km NOT BETWEEN 0.1 AND 100 THEN
    RAISE EXCEPTION 'Bitte prüfe Ausgangsadresse, Standort und Lieferradius.';
  END IF;
  UPDATE delivery_settings SET
    origin_street = trim(p_origin_street),
    origin_house_number = trim(p_origin_house_number),
    origin_postal_code = p_origin_postal_code,
    origin_city = trim(p_origin_city),
    origin_latitude = p_origin_latitude,
    origin_longitude = p_origin_longitude,
    radius_km = p_radius_km,
    updated_at = now()
  WHERE id = 1;
END;
$$;

REVOKE ALL ON FUNCTION admin_save_delivery_settings(text, text, text, text, double precision, double precision, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_save_delivery_settings(text, text, text, text, double precision, double precision, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION admin_add_delivery_area_rule(p_rule_type text, p_target_type text, p_target_value text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Admin-Berechtigung.';
  END IF;
  IF p_rule_type NOT IN ('allow', 'exclude') OR p_target_type NOT IN ('city', 'postal_code')
    OR (p_target_type = 'postal_code' AND p_target_value !~ '^\d{5}$')
    OR (p_target_type = 'city' AND p_target_value !~ '^[[:alpha:]][[:alpha:] ''-]*[[:alpha:]]$') THEN
    RAISE EXCEPTION 'Bitte prüfe die Liefergebietsregel.';
  END IF;
  INSERT INTO delivery_area_rules (rule_type, target_type, target_value)
  VALUES (p_rule_type, p_target_type, trim(p_target_value))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION admin_add_delivery_area_rule(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_add_delivery_area_rule(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION save_customer_profile(p_profile jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_first_name text := trim(p_profile ->> 'first_name');
  v_last_name text := trim(p_profile ->> 'last_name');
  v_phone text := trim(p_profile ->> 'phone');
  v_street text := trim(COALESCE(p_profile ->> 'street', ''));
  v_house_number text := trim(COALESCE(p_profile ->> 'house_number', ''));
  v_postal_code text := trim(COALESCE(p_profile ->> 'postal_code', ''));
  v_city text := trim(COALESCE(p_profile ->> 'city', ''));
  v_address text := '';
  v_check_id uuid := NULLIF(p_profile ->> 'delivery_check_id', '')::uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Bitte anmelden.'; END IF;
  IF v_first_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_last_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_phone !~ '^\+?[0-9() /-]{7,24}$'
    OR length(regexp_replace(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
    RAISE EXCEPTION 'Bitte prüfe Vorname, Nachname und Telefonnummer.';
  END IF;

  IF v_street <> '' OR v_house_number <> '' OR v_postal_code <> '' OR v_city <> '' THEN
    IF NOT validate_delivery_address_check(v_check_id, v_street, v_house_number, v_postal_code, v_city) THEN
      RAISE EXCEPTION 'Die Adresse konnte nicht bestätigt werden oder liegt außerhalb des Liefergebiets.';
    END IF;
    v_address := format('%s %s, %s %s', v_street, v_house_number, v_postal_code, v_city);
  END IF;

  INSERT INTO profiles (id, full_name, first_name, last_name, phone, address, street, house_number, postal_code, city, updated_at)
  VALUES (v_user_id, v_first_name || ' ' || v_last_name, v_first_name, v_last_name, v_phone, v_address, v_street, v_house_number, v_postal_code, v_city, now())
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    phone = EXCLUDED.phone,
    address = EXCLUDED.address,
    street = EXCLUDED.street,
    house_number = EXCLUDED.house_number,
    postal_code = EXCLUDED.postal_code,
    city = EXCLUDED.city,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION save_customer_profile(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION save_customer_profile(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first_name text := trim(COALESCE(NEW.raw_user_meta_data ->> 'first_name', ''));
  v_last_name text := trim(COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''));
  v_phone text := trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', ''));
  v_street text := trim(COALESCE(NEW.raw_user_meta_data ->> 'street', ''));
  v_house_number text := trim(COALESCE(NEW.raw_user_meta_data ->> 'house_number', ''));
  v_postal_code text := trim(COALESCE(NEW.raw_user_meta_data ->> 'postal_code', ''));
  v_city text := trim(COALESCE(NEW.raw_user_meta_data ->> 'city', ''));
  v_address text := '';
  v_check_id uuid := NULLIF(NEW.raw_user_meta_data ->> 'delivery_check_id', '')::uuid;
BEGIN
  IF v_first_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_last_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_phone !~ '^\+?[0-9() /-]{7,24}$'
    OR length(regexp_replace(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
    RAISE EXCEPTION 'Bitte prüfe Vorname, Nachname und Telefonnummer.';
  END IF;

  IF v_street <> '' OR v_house_number <> '' OR v_postal_code <> '' OR v_city <> '' THEN
    IF NOT validate_delivery_address_check(v_check_id, v_street, v_house_number, v_postal_code, v_city) THEN
      RAISE EXCEPTION 'Die Lieferadresse konnte nicht bestätigt werden.';
    END IF;
    v_address := format('%s %s, %s %s', v_street, v_house_number, v_postal_code, v_city);
  END IF;

  INSERT INTO profiles (id, full_name, first_name, last_name, phone, address, street, house_number, postal_code, city)
  VALUES (NEW.id, v_first_name || ' ' || v_last_name, v_first_name, v_last_name, v_phone, v_address, v_street, v_house_number, v_postal_code, v_city)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION place_order(p_order jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
  v_order_id uuid;
  v_order_number integer;
  v_item jsonb;
  v_item_id uuid;
  v_variant_id uuid;
  v_quantity integer;
  v_item_name text;
  v_category_name text;
  v_category_slug text;
  v_image_url text;
  v_variant_name text;
  v_variant_price numeric(10,2);
  v_topping_ids uuid[];
  v_toppings jsonb;
  v_topping_total numeric(10,2);
  v_topping_count integer;
  v_total numeric(10,2) := 0;
  v_first_name text := trim(p_order ->> 'first_name');
  v_last_name text := trim(p_order ->> 'last_name');
  v_phone text := trim(p_order ->> 'phone');
  v_street text := trim(COALESCE(p_order ->> 'street', ''));
  v_house_number text := trim(COALESCE(p_order ->> 'house_number', ''));
  v_postal_code text := trim(COALESCE(p_order ->> 'postal_code', ''));
  v_city text := trim(COALESCE(p_order ->> 'city', ''));
  v_address text;
  v_check_id uuid := NULLIF(p_order ->> 'delivery_check_id', '')::uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Bitte anmelden, um zu bestellen.'; END IF;
  SELECT email_confirmed_at INTO v_email_confirmed_at FROM auth.users WHERE id = v_user_id;
  IF v_email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Bitte bestätige zuerst deine E-Mail-Adresse.'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 30 THEN
    RAISE EXCEPTION 'Der Warenkorb ist leer oder enthält zu viele Positionen.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  IF (SELECT count(*) FROM order_submission_limits WHERE user_id = v_user_id AND created_at > now() - interval '1 hour') >= 5
    OR (SELECT max(created_at) FROM order_submission_limits WHERE user_id = v_user_id) > now() - interval '20 seconds' THEN
    RAISE EXCEPTION 'Zu viele Bestellungen in kurzer Zeit. Bitte versuche es später erneut.';
  END IF;
  INSERT INTO order_submission_limits (user_id) VALUES (v_user_id);
  DELETE FROM order_submission_limits WHERE created_at < now() - interval '1 day';

  IF v_first_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_last_name !~ '^[[:alpha:]]+([-''][[:alpha:]]+)*$'
    OR v_phone !~ '^\+?[0-9() /-]{7,24}$'
    OR length(regexp_replace(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15
    OR (p_order ->> 'type') NOT IN ('lieferung', 'abholung') THEN
    RAISE EXCEPTION 'Bitte prüfe Vorname, Nachname, Telefonnummer und Lieferart.';
  END IF;

  IF p_order ->> 'type' = 'lieferung' THEN
    IF v_street !~ '^[[:alpha:]][[:alpha:] .''-]*[[:alpha:]]$'
      OR v_house_number !~ '^\d{1,5}([A-Za-z]|/\d{1,5}[A-Za-z]?|-\d{1,5}[A-Za-z]?)?$'
      OR v_postal_code !~ '^\d{5}$'
      OR v_city !~ '^[[:alpha:]][[:alpha:] ''-]*[[:alpha:]]$'
      OR NOT validate_delivery_address_check(v_check_id, v_street, v_house_number, v_postal_code, v_city) THEN
      RAISE EXCEPTION 'Bitte gib eine gültige Lieferadresse innerhalb unseres Liefergebiets ein.';
    END IF;
    v_address := format('%s %s, %s %s', v_street, v_house_number, v_postal_code, v_city);
  END IF;

  INSERT INTO orders (user_id, customer_name, phone, address, address_street, address_house_number, postal_code, city, type, notes, status, total)
  VALUES (
    v_user_id, v_first_name || ' ' || v_last_name, v_phone, v_address,
    CASE WHEN p_order ->> 'type' = 'lieferung' THEN v_street END,
    CASE WHEN p_order ->> 'type' = 'lieferung' THEN v_house_number END,
    CASE WHEN p_order ->> 'type' = 'lieferung' THEN v_postal_code END,
    CASE WHEN p_order ->> 'type' = 'lieferung' THEN v_city END,
    p_order ->> 'type', NULLIF(trim(p_order ->> 'notes'), ''), 'neu', 0
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_item ->> 'menu_item_id')::uuid;
    v_variant_id := (v_item ->> 'variant_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    IF v_quantity < 1 OR v_quantity > 20 THEN RAISE EXCEPTION 'Die Artikelmenge muss zwischen 1 und 20 liegen.'; END IF;

    SELECT mi.name, mc.name, mc.slug, mi.image_url, mv.name, mv.price
    INTO v_item_name, v_category_name, v_category_slug, v_image_url, v_variant_name, v_variant_price
    FROM menu_items mi
    JOIN menu_categories mc ON mc.id = mi.category_id AND mc.is_active
    JOIN menu_item_variants mv ON mv.menu_item_id = mi.id AND mv.is_active
    WHERE mi.id = v_item_id AND mi.is_active AND mv.id = v_variant_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ein Artikel ist nicht mehr verfügbar. Bitte aktualisiere deinen Warenkorb.'; END IF;

    SELECT COALESCE(array_agg(DISTINCT value::uuid), ARRAY[]::uuid[])
    INTO v_topping_ids
    FROM jsonb_array_elements_text(COALESCE(v_item -> 'topping_ids', '[]'::jsonb));
    IF cardinality(v_topping_ids) > 10 THEN RAISE EXCEPTION 'Zu viele Extra-Beläge ausgewählt.'; END IF;
    IF cardinality(v_topping_ids) > 0 AND v_category_slug <> 'pizza' THEN RAISE EXCEPTION 'Extra-Beläge sind nur für Pizzen verfügbar.'; END IF;
    SELECT count(*), COALESCE(sum(price), 0),
      COALESCE(jsonb_agg(jsonb_build_object('name', name, 'price', price) ORDER BY sort_order), '[]'::jsonb)
    INTO v_topping_count, v_topping_total, v_toppings
    FROM toppings WHERE id = ANY(v_topping_ids) AND is_active;
    IF v_topping_count <> cardinality(v_topping_ids) THEN RAISE EXCEPTION 'Ein Extra-Belag ist nicht mehr verfügbar.'; END IF;

    v_total := v_total + (v_variant_price + v_topping_total) * v_quantity;
    INSERT INTO order_items (order_id, pizza_name, pizza_image_url, category_name, size, quantity, unit_price, toppings, line_total)
    VALUES (v_order_id, v_item_name, NULLIF(v_image_url, ''), v_category_name, v_variant_name, v_quantity, v_variant_price, v_toppings, (v_variant_price + v_topping_total) * v_quantity);
  END LOOP;

  UPDATE orders SET total = v_total, updated_at = now() WHERE id = v_order_id;
  RETURN jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION place_order(jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION place_order(jsonb, jsonb) TO authenticated;

ALTER TABLE orders REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'delivery_area_rules') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE delivery_area_rules;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'delivery_settings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE delivery_settings;
  END IF;
END;
$$;
