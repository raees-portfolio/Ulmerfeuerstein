CREATE TABLE IF NOT EXISTS admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_admin() TO anon, authenticated;

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE
  policy_row record;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY (ARRAY[
        'profiles', 'orders', 'order_items', 'pizzas', 'toppings', 'admin_users',
        'menu_categories', 'menu_items', 'menu_item_variants'
      ])
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  END LOOP;
END;
$$;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_read_own_profile" ON profiles;
CREATE POLICY "users_read_own_profile" ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid());
DROP POLICY IF EXISTS "users_update_own_profile" ON profiles;
CREATE POLICY "users_update_own_profile" ON profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, full_name, phone, address)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'phone', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'address', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION create_profile_for_new_user();

INSERT INTO profiles (id, full_name, phone, address)
SELECT id,
  COALESCE(raw_user_meta_data ->> 'full_name', ''),
  COALESCE(raw_user_meta_data ->> 'phone', ''),
  COALESCE(raw_user_meta_data ->> 'address', '')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES menu_categories(id) ON DELETE RESTRICT,
  legacy_pizza_id uuid UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  ingredients text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS menu_item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id uuid NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(10,2) NOT NULL CHECK (price > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (menu_item_id, name)
);

INSERT INTO menu_categories (name, slug, sort_order) VALUES
  ('Pizza', 'pizza', 10),
  ('Döner', 'doener', 20),
  ('Lahmacun', 'lahmacun', 30),
  ('Pide', 'pide', 40),
  ('Salate', 'salate', 50),
  ('Beilagen', 'beilagen', 60),
  ('Getränke', 'getraenke', 70)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE pizzas ADD COLUMN IF NOT EXISTS ingredients text NOT NULL DEFAULT '';

INSERT INTO menu_items (legacy_pizza_id, category_id, name, description, ingredients, image_url, is_active, sort_order)
SELECT p.id, c.id, p.name, COALESCE(p.description, ''), p.ingredients, COALESCE(p.image_url, ''), p.is_active, p.sort_order
FROM pizzas p
CROSS JOIN menu_categories c
WHERE c.slug = 'pizza'
ON CONFLICT (legacy_pizza_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price_26'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price_32'
  ) THEN
    EXECUTE $sql$
      INSERT INTO menu_item_variants (menu_item_id, name, price, sort_order)
      SELECT mi.id, v.name, v.price, v.sort_order
      FROM pizzas p
      JOIN menu_items mi ON mi.legacy_pizza_id = p.id
      CROSS JOIN LATERAL (VALUES
        ('26 cm', p.price_26, 10),
        ('32 cm', p.price_32, 20)
      ) AS v(name, price, sort_order)
      WHERE v.price IS NOT NULL AND v.price > 0
        AND NOT EXISTS (
          SELECT 1 FROM menu_item_variants existing WHERE existing.menu_item_id = mi.id
        )
      ON CONFLICT (menu_item_id, name) DO NOTHING
    $sql$;
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price_small'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price_medium'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price_large'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pizzas' AND column_name = 'price'
  ) THEN
    EXECUTE $sql$
      INSERT INTO menu_item_variants (menu_item_id, name, price, sort_order)
      SELECT mi.id, v.name, v.price, v.sort_order
      FROM pizzas p
      JOIN menu_items mi ON mi.legacy_pizza_id = p.id
      CROSS JOIN LATERAL (VALUES
        ('Klein', p.price_small, 10),
        ('Mittel', COALESCE(p.price_medium, p.price), 20),
        ('Groß', COALESCE(p.price_large, p.price_medium, p.price), 30)
      ) AS v(name, price, sort_order)
      WHERE v.price IS NOT NULL AND v.price > 0
        AND NOT EXISTS (
          SELECT 1 FROM menu_item_variants existing WHERE existing.menu_item_id = mi.id
        )
      ON CONFLICT (menu_item_id, name) DO NOTHING
    $sql$;
  ELSE
    RAISE EXCEPTION 'No supported legacy pizza price columns were found.';
  END IF;
END;
$$;

ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_item_variants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_menu_categories" ON menu_categories;
CREATE POLICY "public_read_menu_categories" ON menu_categories FOR SELECT TO anon, authenticated
  USING (is_active OR is_admin());
DROP POLICY IF EXISTS "admin_manage_menu_categories" ON menu_categories;
CREATE POLICY "admin_manage_menu_categories" ON menu_categories FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "public_read_menu_items" ON menu_items;
CREATE POLICY "public_read_menu_items" ON menu_items FOR SELECT TO anon, authenticated
  USING (is_active OR is_admin());
DROP POLICY IF EXISTS "admin_manage_menu_items" ON menu_items;
CREATE POLICY "admin_manage_menu_items" ON menu_items FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "public_read_menu_variants" ON menu_item_variants;
CREATE POLICY "public_read_menu_variants" ON menu_item_variants FOR SELECT TO anon, authenticated
  USING (is_active OR is_admin());
DROP POLICY IF EXISTS "admin_manage_menu_variants" ON menu_item_variants;
CREATE POLICY "admin_manage_menu_variants" ON menu_item_variants FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "public_read_pizzas" ON pizzas;
DROP POLICY IF EXISTS "auth_insert_pizzas" ON pizzas;
DROP POLICY IF EXISTS "auth_update_pizzas" ON pizzas;
DROP POLICY IF EXISTS "auth_delete_pizzas" ON pizzas;
CREATE POLICY "admin_manage_legacy_pizzas" ON pizzas FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "public_read_toppings" ON toppings;
DROP POLICY IF EXISTS "auth_insert_toppings" ON toppings;
DROP POLICY IF EXISTS "auth_update_toppings" ON toppings;
DROP POLICY IF EXISTS "auth_delete_toppings" ON toppings;
CREATE POLICY "public_read_active_toppings" ON toppings FOR SELECT TO anon, authenticated
  USING (is_active OR is_admin());
CREATE POLICY "admin_manage_toppings" ON toppings FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS category_name text NOT NULL DEFAULT 'Pizza';
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_size_check;
ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'neu';
UPDATE orders SET status = 'neu' WHERE status = 'new';

CREATE INDEX IF NOT EXISTS idx_menu_items_category_sort ON menu_items(category_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_menu_variants_item_sort ON menu_item_variants(menu_item_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins_read_own_membership" ON admin_users;
CREATE POLICY "admins_read_own_membership" ON admin_users FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "public_insert_orders" ON orders;
DROP POLICY IF EXISTS "auth_read_orders" ON orders;
DROP POLICY IF EXISTS "auth_update_orders" ON orders;
DROP POLICY IF EXISTS "auth_delete_orders" ON orders;
CREATE POLICY "customers_read_own_orders" ON orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_admin());
CREATE POLICY "admins_update_orders" ON orders FOR UPDATE TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admins_delete_orders" ON orders FOR DELETE TO authenticated
  USING (is_admin());

DROP POLICY IF EXISTS "public_insert_order_items" ON order_items;
DROP POLICY IF EXISTS "auth_read_order_items" ON order_items;
DROP POLICY IF EXISTS "auth_update_order_items" ON order_items;
DROP POLICY IF EXISTS "auth_delete_order_items" ON order_items;
CREATE POLICY "customers_read_own_order_items" ON order_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM orders o
    WHERE o.id = order_items.order_id AND (o.user_id = auth.uid() OR is_admin())
  ));
CREATE POLICY "admins_manage_order_items" ON order_items FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

CREATE TABLE IF NOT EXISTS order_submission_limits (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE order_submission_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON order_submission_limits FROM anon, authenticated;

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
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Bitte anmelden, um zu bestellen.';
  END IF;

  SELECT email_confirmed_at INTO v_email_confirmed_at
  FROM auth.users WHERE id = v_user_id;
  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Der Warenkorb ist ungültig.';
  END IF;
  IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'Der Warenkorb ist leer oder enthält zu viele Positionen.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  IF (SELECT count(*) FROM order_submission_limits
      WHERE user_id = v_user_id AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'Zu viele Bestellungen in kurzer Zeit. Bitte versuche es später erneut.';
  END IF;
  IF (SELECT max(created_at) FROM order_submission_limits WHERE user_id = v_user_id) > now() - interval '20 seconds' THEN
    RAISE EXCEPTION 'Bitte warte kurz, bevor du eine weitere Bestellung aufgibst.';
  END IF;
  INSERT INTO order_submission_limits (user_id) VALUES (v_user_id);
  DELETE FROM order_submission_limits WHERE created_at < now() - interval '1 day';

  IF COALESCE(length(trim(p_order ->> 'customer_name')), 0) < 3
    OR COALESCE(length(trim(p_order ->> 'phone')), 0) < 7
    OR (p_order ->> 'type') NOT IN ('lieferung', 'abholung') THEN
    RAISE EXCEPTION 'Bitte prüfe Name, Telefonnummer und Lieferart.';
  END IF;
  IF p_order ->> 'type' = 'lieferung' AND COALESCE(length(trim(p_order ->> 'address')), 0) < 8 THEN
    RAISE EXCEPTION 'Für die Lieferung fehlt eine vollständige Adresse.';
  END IF;

  INSERT INTO orders (user_id, customer_name, phone, address, type, notes, status, total)
  VALUES (
    v_user_id,
    trim(p_order ->> 'customer_name'),
    trim(p_order ->> 'phone'),
    CASE WHEN p_order ->> 'type' = 'lieferung' THEN trim(p_order ->> 'address') ELSE NULL END,
    p_order ->> 'type',
    NULLIF(trim(p_order ->> 'notes'), ''),
    'neu',
    0
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_item ->> 'menu_item_id')::uuid;
    v_variant_id := (v_item ->> 'variant_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    IF v_quantity < 1 OR v_quantity > 20 THEN
      RAISE EXCEPTION 'Die Artikelmenge muss zwischen 1 und 20 liegen.';
    END IF;

    SELECT mi.name, mc.name, mc.slug, mi.image_url, mv.name, mv.price
    INTO v_item_name, v_category_name, v_category_slug, v_image_url, v_variant_name, v_variant_price
    FROM menu_items mi
    JOIN menu_categories mc ON mc.id = mi.category_id AND mc.is_active
    JOIN menu_item_variants mv ON mv.menu_item_id = mi.id AND mv.is_active
    WHERE mi.id = v_item_id AND mi.is_active AND mv.id = v_variant_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ein Artikel ist nicht mehr verfügbar. Bitte aktualisiere deinen Warenkorb.';
    END IF;

    SELECT COALESCE(array_agg(DISTINCT value::uuid), ARRAY[]::uuid[])
    INTO v_topping_ids
    FROM jsonb_array_elements_text(COALESCE(v_item -> 'topping_ids', '[]'::jsonb));
    IF cardinality(v_topping_ids) > 10 THEN
      RAISE EXCEPTION 'Zu viele Extra-Beläge ausgewählt.';
    END IF;
    IF cardinality(v_topping_ids) > 0 AND v_category_slug <> 'pizza' THEN
      RAISE EXCEPTION 'Extra-Beläge sind nur für Pizzen verfügbar.';
    END IF;
    SELECT count(*), COALESCE(sum(price), 0),
      COALESCE(jsonb_agg(jsonb_build_object('name', name, 'price', price) ORDER BY sort_order), '[]'::jsonb)
    INTO v_topping_count, v_topping_total, v_toppings
    FROM toppings WHERE id = ANY(v_topping_ids) AND is_active;
    IF v_topping_count <> cardinality(v_topping_ids) THEN
      RAISE EXCEPTION 'Ein Extra-Belag ist nicht mehr verfügbar. Bitte aktualisiere deinen Warenkorb.';
    END IF;

    v_total := v_total + (v_variant_price + v_topping_total) * v_quantity;
    INSERT INTO order_items (
      order_id, pizza_name, pizza_image_url, category_name, size,
      quantity, unit_price, toppings, line_total
    ) VALUES (
      v_order_id, v_item_name, NULLIF(v_image_url, ''), v_category_name, v_variant_name,
      v_quantity, v_variant_price, v_toppings, (v_variant_price + v_topping_total) * v_quantity
    );
  END LOOP;

  UPDATE orders SET total = v_total, updated_at = now() WHERE id = v_order_id;
  RETURN jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION place_order(jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION place_order(jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION admin_save_menu_item(
  p_item_id uuid,
  p_category_id uuid,
  p_name text,
  p_description text,
  p_ingredients text,
  p_image_url text,
  p_variants jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item_id uuid := p_item_id;
  v_variant jsonb;
  v_variant_name text;
  v_variant_price numeric(10,2);
  v_sort_order integer := 0;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Admin-Berechtigung.';
  END IF;
  IF COALESCE(length(trim(p_name)), 0) < 2
    OR NOT EXISTS (SELECT 1 FROM menu_categories WHERE id = p_category_id)
    OR p_variants IS NULL
    OR jsonb_typeof(p_variants) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_variants) < 1
    OR jsonb_array_length(p_variants) > 10 THEN
    RAISE EXCEPTION 'Bitte prüfe Name, Kategorie und Preisvarianten.';
  END IF;

  IF v_item_id IS NULL THEN
    INSERT INTO menu_items (category_id, name, description, ingredients, image_url, sort_order)
    VALUES (p_category_id, trim(p_name), COALESCE(trim(p_description), ''), COALESCE(trim(p_ingredients), ''), COALESCE(trim(p_image_url), ''), 100)
    RETURNING id INTO v_item_id;
  ELSE
    UPDATE menu_items SET
      category_id = p_category_id,
      name = trim(p_name),
      description = COALESCE(trim(p_description), ''),
      ingredients = COALESCE(trim(p_ingredients), ''),
      image_url = COALESCE(trim(p_image_url), ''),
      updated_at = now()
    WHERE id = v_item_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Artikel nicht gefunden.';
    END IF;
  END IF;

  DELETE FROM menu_item_variants WHERE menu_item_id = v_item_id;
  FOR v_variant IN SELECT value FROM jsonb_array_elements(p_variants)
  LOOP
    v_variant_name := trim(v_variant ->> 'name');
    v_variant_price := (v_variant ->> 'price')::numeric(10,2);
    IF COALESCE(length(v_variant_name), 0) < 1 OR v_variant_price <= 0 THEN
      RAISE EXCEPTION 'Jede Variante benötigt einen Namen und einen Preis über 0.';
    END IF;
    INSERT INTO menu_item_variants (menu_item_id, name, price, sort_order)
    VALUES (v_item_id, v_variant_name, v_variant_price, v_sort_order);
    v_sort_order := v_sort_order + 10;
  END LOOP;
  RETURN v_item_id;
END;
$$;

REVOKE ALL ON FUNCTION admin_save_menu_item(uuid, uuid, text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_save_menu_item(uuid, uuid, text, text, text, text, jsonb) TO authenticated;

ALTER TABLE orders REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'menu_categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE menu_categories;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'menu_items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE menu_items;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'menu_item_variants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE menu_item_variants;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'toppings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE toppings;
  END IF;
END;
$$;