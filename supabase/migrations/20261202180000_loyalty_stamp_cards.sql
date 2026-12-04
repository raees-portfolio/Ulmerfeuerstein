CREATE TABLE IF NOT EXISTS loyalty_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  reward_description text NOT NULL DEFAULT '',
  rule_type text NOT NULL DEFAULT 'orders'
    CHECK (rule_type IN ('orders', 'spend', 'item')),
  target_value numeric(10,2) NOT NULL DEFAULT 1,
  target_item_name text NOT NULL DEFAULT '',
  stamp_goal integer NOT NULL DEFAULT 10 CHECK (stamp_goal > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loyalty_progress (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program_id uuid NOT NULL REFERENCES loyalty_programs(id) ON DELETE CASCADE,
  current_stamps integer NOT NULL DEFAULT 0 CHECK (current_stamps >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, program_id)
);

ALTER TABLE loyalty_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_active_loyalty_programs" ON loyalty_programs;
CREATE POLICY "public_read_active_loyalty_programs" ON loyalty_programs
  FOR SELECT TO anon, authenticated
  USING (is_active OR is_admin());

DROP POLICY IF EXISTS "admin_manage_loyalty_programs" ON loyalty_programs;
CREATE POLICY "admin_manage_loyalty_programs" ON loyalty_programs
  FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "users_read_own_loyalty_progress" ON loyalty_progress;
CREATE POLICY "users_read_own_loyalty_progress" ON loyalty_progress
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION award_loyalty_stamps()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_program record;
  v_increment integer;
BEGIN
  IF NEW.user_id IS NULL OR NEW.status <> 'abgeschlossen'
    OR OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  FOR v_program IN
    SELECT * FROM loyalty_programs WHERE is_active
  LOOP
    v_increment := 0;

    IF v_program.rule_type = 'orders' THEN
      v_increment := 1;
    ELSIF v_program.rule_type = 'spend' THEN
      IF v_program.target_value > 0 THEN
        v_increment := floor(NEW.total / v_program.target_value)::integer;
      END IF;
    ELSIF v_program.rule_type = 'item' THEN
      SELECT COALESCE(SUM(oi.quantity), 0)::integer
      INTO v_increment
      FROM order_items oi
      WHERE oi.order_id = NEW.id
        AND lower(trim(oi.pizza_name)) = lower(trim(v_program.target_item_name));
    END IF;

    IF v_increment > 0 THEN
      INSERT INTO loyalty_progress (user_id, program_id, current_stamps, updated_at)
      VALUES (NEW.user_id, v_program.id, v_increment, now())
      ON CONFLICT (user_id, program_id) DO UPDATE
      SET current_stamps = loyalty_progress.current_stamps + v_increment,
          updated_at = now();
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_completed_award_loyalty ON orders;
CREATE TRIGGER on_order_completed_award_loyalty
  AFTER UPDATE OF status ON orders
  FOR EACH ROW
  EXECUTE FUNCTION award_loyalty_stamps();
