ALTER TABLE profiles ADD COLUMN IF NOT EXISTS delivery_instructions text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_time timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_instructions text NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS menu_item_id uuid REFERENCES menu_items(id) ON DELETE SET NULL;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES menu_item_variants(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION save_customer_profile(p_profile jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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
  v_delivery_instructions text := left(trim(COALESCE(p_profile ->> 'delivery_instructions', '')), 240);
  v_check_id uuid := NULLIF(p_profile ->> 'delivery_check_id', '')::uuid;
  v_address text := '';
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Bitte anmelden.'; END IF;
  IF NOT is_valid_person_name(v_first_name) OR NOT is_valid_person_name(v_last_name) OR NOT is_valid_phone(v_phone) THEN
    RAISE EXCEPTION 'Bitte prüfe Vorname, Nachname und Telefonnummer.';
  END IF;
  IF v_street <> '' OR v_house_number <> '' OR v_postal_code <> '' OR v_city <> '' THEN
    IF NOT is_valid_street(v_street) OR NOT is_valid_house_number(v_house_number)
      OR NOT is_valid_postal_code(v_postal_code) OR NOT is_valid_city(v_city)
      OR NOT validate_delivery_address_check(v_check_id, v_street, v_house_number, v_postal_code, v_city) THEN
      RAISE EXCEPTION 'Die Adresse konnte nicht bestätigt werden oder liegt außerhalb des Liefergebiets.';
    END IF;
    v_address := format('%s %s, %s %s', v_street, v_house_number, v_postal_code, v_city);
  END IF;
  INSERT INTO profiles (id, full_name, first_name, last_name, phone, address, street, house_number, postal_code, city, delivery_instructions, updated_at)
  VALUES (v_user_id, v_first_name || ' ' || v_last_name, v_first_name, v_last_name, v_phone, v_address,
    v_street, v_house_number, v_postal_code, v_city, v_delivery_instructions, now())
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name, phone = EXCLUDED.phone, address = EXCLUDED.address, street = EXCLUDED.street,
    house_number = EXCLUDED.house_number, postal_code = EXCLUDED.postal_code, city = EXCLUDED.city,
    delivery_instructions = EXCLUDED.delivery_instructions, updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION save_customer_profile(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION save_customer_profile(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION create_profile_for_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_first_name text := trim(COALESCE(NEW.raw_user_meta_data ->> 'first_name', ''));
  v_last_name text := trim(COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''));
  v_phone text := trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', ''));
  v_street text := trim(COALESCE(NEW.raw_user_meta_data ->> 'street', ''));
  v_house_number text := trim(COALESCE(NEW.raw_user_meta_data ->> 'house_number', ''));
  v_postal_code text := trim(COALESCE(NEW.raw_user_meta_data ->> 'postal_code', ''));
  v_city text := trim(COALESCE(NEW.raw_user_meta_data ->> 'city', ''));
  v_delivery_instructions text := left(trim(COALESCE(NEW.raw_user_meta_data ->> 'delivery_instructions', '')), 240);
  v_check_id uuid := NULLIF(NEW.raw_user_meta_data ->> 'delivery_check_id', '')::uuid;
  v_address text := '';
BEGIN
  IF NOT is_valid_person_name(v_first_name) OR NOT is_valid_person_name(v_last_name) OR NOT is_valid_phone(v_phone) THEN
    RAISE EXCEPTION 'Bitte prüfe Vorname, Nachname und Telefonnummer.';
  END IF;
  IF v_street <> '' OR v_house_number <> '' OR v_postal_code <> '' OR v_city <> '' THEN
    IF NOT is_valid_street(v_street) OR NOT is_valid_house_number(v_house_number)
      OR NOT is_valid_postal_code(v_postal_code) OR NOT is_valid_city(v_city)
      OR NOT validate_delivery_address_check(v_check_id, v_street, v_house_number, v_postal_code, v_city) THEN
      RAISE EXCEPTION 'Die Lieferadresse konnte nicht bestätigt werden.';
    END IF;
    v_address := format('%s %s, %s %s', v_street, v_house_number, v_postal_code, v_city);
  END IF;
  INSERT INTO profiles (id, full_name, first_name, last_name, phone, address, street, house_number, postal_code, city, delivery_instructions)
  VALUES (NEW.id, v_first_name || ' ' || v_last_name, v_first_name, v_last_name, v_phone, v_address,
    v_street, v_house_number, v_postal_code, v_city, v_delivery_instructions)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  v_definition text;
  v_old text;
  v_insert_position integer;
  v_item_insert_start integer;
  v_item_insert_end integer;
BEGIN
  SELECT pg_get_functiondef('public.place_order(jsonb,jsonb)'::regprocedure) INTO v_definition;

  v_insert_position := strpos(v_definition, '  INSERT INTO orders (');
  IF v_insert_position = 0 THEN RAISE EXCEPTION 'place_order orders insert anchor not found'; END IF;
  v_definition := overlay(v_definition placing
    '  IF NULLIF(p_order ->> ''delivery_time'', '''') IS NOT NULL THEN' || E'\n' ||
    '    IF (p_order ->> ''delivery_time'')::timestamptz < now() + interval ''45 minutes''' || E'\n' ||
    '      OR (p_order ->> ''delivery_time'')::timestamptz > now() + interval ''14 days''' || E'\n' ||
    '      OR ((p_order ->> ''delivery_time'')::timestamptz AT TIME ZONE ''Europe/Berlin'')::time < time ''11:00''' || E'\n' ||
    '      OR ((p_order ->> ''delivery_time'')::timestamptz AT TIME ZONE ''Europe/Berlin'')::time >= time ''22:00''' || E'\n' ||
    '      OR mod((extract(hour FROM ((p_order ->> ''delivery_time'')::timestamptz AT TIME ZONE ''Europe/Berlin''))::integer * 60) +' ||
    ' extract(minute FROM ((p_order ->> ''delivery_time'')::timestamptz AT TIME ZONE ''Europe/Berlin''))::integer - 660, 15) <> 0' || E'\n' ||
    '      OR extract(second FROM ((p_order ->> ''delivery_time'')::timestamptz AT TIME ZONE ''Europe/Berlin'')) <> 0 THEN' || E'\n' ||
    '      RAISE EXCEPTION ''Vorbestellungen sind mindestens 45 Minuten im Voraus, maximal 14 Tage und nur von 11:00 bis 21:45 Uhr in 15-Minuten-Schritten möglich.'';' || E'\n' ||
    '    END IF;' || E'\n' ||
    '  END IF;' || E'\n' from v_insert_position for 0);

  v_old := 'status, total)';
  IF position(v_old IN v_definition) = 0 THEN RAISE EXCEPTION 'place_order order column anchor not found'; END IF;
  v_definition := replace(v_definition, v_old, 'delivery_time, delivery_instructions, status, total)');

  v_old := 'p_order ->> ''type'', NULLIF(trim(p_order ->> ''notes''), ''''), ''neu'', 0)';
  IF position(v_old IN v_definition) = 0 THEN RAISE EXCEPTION 'place_order order value anchor not found'; END IF;
  v_definition := replace(v_definition, v_old,
    'p_order ->> ''type'', NULLIF(trim(p_order ->> ''notes''), ''''), NULLIF(p_order ->> ''delivery_time'', '''')::timestamptz,' ||
    ' CASE WHEN p_order ->> ''type'' = ''lieferung'' THEN v_delivery_instructions ELSE '''' END, ''neu'', 0)');

  v_old := 'jsonb_build_object(''name'', name, ''price'', price)';
  IF position(v_old IN v_definition) = 0 THEN RAISE EXCEPTION 'place_order topping snapshot anchor not found'; END IF;
  v_definition := replace(v_definition, v_old, 'jsonb_build_object(''id'', id, ''name'', name, ''price'', price)');

  v_item_insert_start := strpos(v_definition, 'INSERT INTO order_items (');
  v_item_insert_end := strpos(substr(v_definition, v_item_insert_start), ';') + v_item_insert_start - 1;
  IF v_item_insert_start = 0 OR v_item_insert_end < v_item_insert_start THEN
    RAISE EXCEPTION 'place_order item snapshot statement not found';
  END IF;
  v_definition := overlay(v_definition placing
    'INSERT INTO order_items (order_id, menu_item_id, variant_id, pizza_name, pizza_image_url, category_name, size, quantity, unit_price, toppings, line_total)' || E'\n' ||
    '    VALUES (v_order_id, v_item_id, v_variant_id, v_item_name, NULLIF(v_image_url, ''''), v_category_name, v_variant_name, v_quantity, v_variant_price, v_toppings, (v_variant_price + v_topping_total) * v_quantity);'
    from v_item_insert_start for v_item_insert_end - v_item_insert_start + 1);

  EXECUTE v_definition;
END;
$$;
