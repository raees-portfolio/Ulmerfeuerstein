ALTER TABLE loyalty_progress ADD COLUMN IF NOT EXISTS available_vouchers integer NOT NULL DEFAULT 0;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_stamp_awarded boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS loyalty_order_awards (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stamp_count integer NOT NULL DEFAULT 1 CHECK (stamp_count = 1),
  awarded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loyalty_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program_id uuid REFERENCES loyalty_programs(id) ON DELETE SET NULL,
  code text NOT NULL UNIQUE,
  reward_description text NOT NULL DEFAULT 'Gratis-Margarita',
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'reserved', 'used', 'cancelled')),
  reserved_at timestamptz,
  used_order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE loyalty_order_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_vouchers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_loyalty_awards" ON loyalty_order_awards;
CREATE POLICY "users_read_own_loyalty_awards" ON loyalty_order_awards
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users_read_own_loyalty_vouchers" ON loyalty_vouchers;
CREATE POLICY "users_read_own_loyalty_vouchers" ON loyalty_vouchers
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins_read_loyalty_awards" ON loyalty_order_awards;
CREATE POLICY "admins_read_loyalty_awards" ON loyalty_order_awards
  FOR SELECT TO authenticated
  USING (is_admin());

DROP POLICY IF EXISTS "admins_read_loyalty_vouchers" ON loyalty_vouchers;
CREATE POLICY "admins_read_loyalty_vouchers" ON loyalty_vouchers
  FOR SELECT TO authenticated
  USING (is_admin());

CREATE OR REPLACE FUNCTION award_completed_order_loyalty()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_program loyalty_programs;
  v_before integer := 0;
  v_after integer := 0;
  v_goal integer;
  v_voucher_count integer;
BEGIN
  IF NEW.user_id IS NULL
    OR NEW.status <> 'abgeschlossen'
    OR OLD.status IS NOT DISTINCT FROM NEW.status
    OR NEW.loyalty_stamp_awarded THEN
    RETURN NEW;
  END IF;

  IF EXISTS (SELECT 1 FROM loyalty_order_awards WHERE order_id = NEW.id) THEN
    UPDATE orders SET loyalty_stamp_awarded = true WHERE id = NEW.id;
    RETURN NEW;
  END IF;

  SELECT * INTO v_program
  FROM loyalty_programs
  WHERE is_active AND rule_type = 'orders'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_program.id IS NULL THEN
    UPDATE orders SET loyalty_stamp_awarded = true WHERE id = NEW.id;
    RETURN NEW;
  END IF;

  INSERT INTO loyalty_order_awards (order_id, user_id, stamp_count)
  VALUES (NEW.id, NEW.user_id, 1)
  ON CONFLICT (order_id) DO NOTHING;

  IF NOT FOUND THEN
    UPDATE orders SET loyalty_stamp_awarded = true WHERE id = NEW.id;
    RETURN NEW;
  END IF;

  SELECT COALESCE(current_stamps, 0) INTO v_before
  FROM loyalty_progress
  WHERE user_id = NEW.user_id AND program_id = v_program.id;

  INSERT INTO loyalty_progress (user_id, program_id, current_stamps, updated_at)
  VALUES (NEW.user_id, v_program.id, 1, now())
  ON CONFLICT (user_id, program_id) DO UPDATE
  SET current_stamps = loyalty_progress.current_stamps + 1,
      updated_at = now()
  RETURNING current_stamps INTO v_after;

  v_goal := GREATEST(1, v_program.stamp_goal);
  v_voucher_count := GREATEST(0, floor(v_after / v_goal)::integer - floor(v_before / v_goal)::integer);

  UPDATE loyalty_progress
  SET available_vouchers = COALESCE(available_vouchers, 0) + v_voucher_count
  WHERE user_id = NEW.user_id AND program_id = v_program.id;

  FOR v_voucher_count IN 1..v_voucher_count LOOP
    INSERT INTO loyalty_vouchers (
      user_id, program_id, code, reward_description, status, expires_at
    )
    VALUES (
      NEW.user_id,
      v_program.id,
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      CASE WHEN btrim(v_program.reward_description) <> ''
        THEN v_program.reward_description
        ELSE 'Gratis-Margarita'
      END,
      'available',
      now() + interval '365 days'
    );
  END LOOP;

  UPDATE orders SET loyalty_stamp_awarded = true WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_completed_award_loyalty ON orders;
CREATE TRIGGER on_order_completed_award_loyalty
  AFTER UPDATE OF status ON orders
  FOR EACH ROW
  EXECUTE FUNCTION award_completed_order_loyalty();

CREATE OR REPLACE FUNCTION admin_verify_completed_loyalty_order(p_card_code text, p_order_number integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card loyalty_cards;
  v_order orders;
  v_award loyalty_order_awards;
  v_program loyalty_programs;
  v_progress loyalty_progress;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Administratorberechtigung.';
  END IF;

  SELECT * INTO v_card
  FROM loyalty_cards
  WHERE upper(card_code) = upper(trim(p_card_code))
    AND is_active;
  IF v_card.id IS NULL THEN
    RAISE EXCEPTION 'Diese Stempelkarte ist unbekannt oder gesperrt.';
  END IF;

  SELECT * INTO v_order
  FROM orders
  WHERE order_number = p_order_number;
  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Diese Bestellung existiert nicht.';
  END IF;
  IF v_order.user_id IS DISTINCT FROM v_card.user_id THEN
    RAISE EXCEPTION 'Diese Bestellung gehört nicht zu dieser Karte.';
  END IF;
  IF v_order.status <> 'abgeschlossen' THEN
    RAISE EXCEPTION 'Die Bestellung ist noch nicht zugestellt bzw. abgeschlossen.';
  END IF;

  SELECT * INTO v_award
  FROM loyalty_order_awards
  WHERE order_id = v_order.id;

  SELECT * INTO v_program
  FROM loyalty_programs
  WHERE is_active AND rule_type = 'orders'
  ORDER BY created_at ASC
  LIMIT 1;

  SELECT * INTO v_progress
  FROM loyalty_progress
  WHERE user_id = v_card.user_id
    AND program_id = v_program.id;

  RETURN jsonb_build_object(
    'valid', v_award.order_id IS NOT NULL,
    'already_awarded', v_award.order_id IS NOT NULL,
    'order_number', v_order.order_number,
    'customer_name', v_order.customer_name,
    'current_stamps', COALESCE(v_progress.current_stamps, 0),
    'stamp_goal', COALESCE(v_program.stamp_goal, 10),
    'available_vouchers', COALESCE(v_progress.available_vouchers, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION admin_verify_completed_loyalty_order(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_verify_completed_loyalty_order(text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION reserve_loyalty_voucher(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_voucher loyalty_vouchers;
BEGIN
  SELECT * INTO v_voucher
  FROM loyalty_vouchers
  WHERE upper(code) = upper(trim(p_code))
    AND user_id = auth.uid();

  IF v_voucher.id IS NULL THEN
    RAISE EXCEPTION 'Dieser Gutschein gehört nicht zu deinem Konto.';
  END IF;
  IF v_voucher.status = 'used' THEN
    RAISE EXCEPTION 'Dieser Gutschein wurde bereits eingelöst.';
  END IF;
  IF v_voucher.status = 'cancelled' THEN
    RAISE EXCEPTION 'Dieser Gutschein ist nicht mehr gültig.';
  END IF;
  IF v_voucher.expires_at IS NOT NULL AND v_voucher.expires_at < now() THEN
    RAISE EXCEPTION 'Dieser Gutschein ist abgelaufen.';
  END IF;

  UPDATE loyalty_vouchers
  SET status = 'reserved', reserved_at = now()
  WHERE id = v_voucher.id
    AND status IN ('available', 'reserved');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dieser Gutschein ist gerade nicht verfügbar.';
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_voucher.code,
    'reward_description', v_voucher.reward_description
  );
END;
$$;

REVOKE ALL ON FUNCTION reserve_loyalty_voucher(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reserve_loyalty_voucher(text) TO authenticated;

DO $$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.place_order(jsonb,jsonb)'::regprocedure)
  INTO v_definition;

  IF position('v_voucher_code text' IN v_definition) = 0 THEN
    v_definition := replace(
      v_definition,
      '  v_address text;',
      '  v_address text;' || E'\n' ||
      '  v_voucher_code text := upper(trim(COALESCE(p_order ->> ''loyalty_voucher_code'', '''')));' || E'\n' ||
      '  v_voucher_id uuid;' || E'\n' ||
      '  v_discount numeric(10,2) := 0;' || E'\n'
    );
  END IF;

  IF position('IF v_voucher_code <> ''''' IN v_definition) = 0 THEN
    v_definition := replace(
      v_definition,
      '  UPDATE orders SET total = v_total, updated_at = now() WHERE id = v_order_id;',
      '  UPDATE orders SET total = v_total, updated_at = now() WHERE id = v_order_id;' || E'\n' ||
      '  IF v_voucher_code <> '''' THEN' || E'\n' ||
      '    SELECT id INTO v_voucher_id' || E'\n' ||
      '    FROM loyalty_vouchers' || E'\n' ||
      '    WHERE upper(code) = v_voucher_code' || E'\n' ||
      '      AND user_id = v_user_id' || E'\n' ||
      '      AND status = ''reserved''' || E'\n' ||
      '      AND (expires_at IS NULL OR expires_at >= now())' || E'\n' ||
      '    FOR UPDATE;' || E'\n' ||
      '    IF v_voucher_id IS NULL THEN' || E'\n' ||
      '      RAISE EXCEPTION ''Der Gutschein ist ungültig, abgelaufen oder wurde bereits verwendet.'';' || E'\n' ||
      '    END IF;' || E'\n' ||
      '    SELECT MIN(mv.price) INTO v_discount' || E'\n' ||
      '    FROM menu_items mi' || E'\n' ||
      '    JOIN menu_categories mc ON mc.id = mi.category_id' || E'\n' ||
      '    JOIN menu_item_variants mv ON mv.menu_item_id = mi.id AND mv.is_active' || E'\n' ||
      '    WHERE mi.is_active AND mc.is_active' || E'\n' ||
      '      AND (lower(mi.name) LIKE ''%margharita%'' OR lower(mi.name) LIKE ''%margherita%'');' || E'\n' ||
      '    IF v_discount IS NULL OR v_discount <= 0 THEN' || E'\n' ||
      '      RAISE EXCEPTION ''Für diesen Gutschein ist aktuell keine gültige Margarita verfügbar.'';' || E'\n' ||
      '    END IF;' || E'\n' ||
      '    v_total := GREATEST(0, v_total - v_discount);' || E'\n' ||
      '    UPDATE orders SET total = v_total, updated_at = now() WHERE id = v_order_id;' || E'\n' ||
      '    UPDATE loyalty_vouchers' || E'\n' ||
      '      SET status = ''used'', used_order_id = v_order_id, used_at = now(), reserved_at = NULL' || E'\n' ||
      '    WHERE id = v_voucher_id;' || E'\n' ||
      '  END IF;'
    );
  END IF;

  IF position('''voucher_discount''' IN v_definition) = 0 THEN
    v_definition := replace(
      v_definition,
      '  RETURN jsonb_build_object(''id'', v_order_id, ''order_number'', v_order_number, ''total'', v_total);',
      '  RETURN jsonb_build_object(''id'', v_order_id, ''order_number'', v_order_number, ''total'', v_total, ''voucher_discount'', v_discount);'
    );
  END IF;

  EXECUTE v_definition;
END;
$$;
