CREATE TABLE IF NOT EXISTS restaurant_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  estimated_wait_time text NOT NULL DEFAULT '30-45 Min.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(estimated_wait_time) BETWEEN 3 AND 40)
);
INSERT INTO restaurant_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE restaurant_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read_restaurant_settings" ON restaurant_settings;
CREATE POLICY "public_read_restaurant_settings" ON restaurant_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin_manage_restaurant_settings" ON restaurant_settings;
CREATE POLICY "admin_manage_restaurant_settings" ON restaurant_settings FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DO $$
DECLARE
  v_function_definition text;
  v_restricted_statement text := 'IF cardinality(v_topping_ids) > 0 AND v_category_slug <> ''pizza'' THEN RAISE EXCEPTION ''Extra-Beläge sind nur für Pizzen verfügbar.''; END IF;';
BEGIN
  SELECT pg_get_functiondef('public.place_order(jsonb,jsonb)'::regprocedure)
  INTO v_function_definition;
  IF position(v_restricted_statement IN v_function_definition) = 0 THEN
    RAISE EXCEPTION 'Expected pizza-only topping validation was not found; place_order was not changed.';
  END IF;
  v_function_definition := replace(v_function_definition, v_restricted_statement, '');
  EXECUTE v_function_definition;
END;
$$;
