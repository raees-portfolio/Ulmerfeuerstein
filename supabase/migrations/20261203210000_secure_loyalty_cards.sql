CREATE TABLE IF NOT EXISTS loyalty_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  card_code text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loyalty_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  program_id uuid REFERENCES loyalty_programs(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('grant_stamp', 'redeem')),
  stamp_change integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE loyalty_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_loyalty_card" ON loyalty_cards;
CREATE POLICY "users_read_own_loyalty_card" ON loyalty_cards
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins_read_loyalty_cards" ON loyalty_cards;
CREATE POLICY "admins_read_loyalty_cards" ON loyalty_cards
  FOR SELECT TO authenticated
  USING (is_admin());

DROP POLICY IF EXISTS "admins_read_loyalty_audit" ON loyalty_audit;
CREATE POLICY "admins_read_loyalty_audit" ON loyalty_audit
  FOR SELECT TO authenticated
  USING (is_admin());

CREATE OR REPLACE FUNCTION ensure_loyalty_card()
RETURNS loyalty_cards
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_card loyalty_cards;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Bitte anmelden.';
  END IF;

  SELECT * INTO v_card
  FROM loyalty_cards
  WHERE user_id = v_user_id;

  IF v_card.id IS NULL THEN
    INSERT INTO loyalty_cards (user_id, card_code)
    VALUES (
      v_user_id,
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
    )
    ON CONFLICT (user_id) DO NOTHING
    RETURNING * INTO v_card;

    IF v_card.id IS NULL THEN
      SELECT * INTO v_card FROM loyalty_cards WHERE user_id = v_user_id;
    END IF;
  END IF;

  RETURN v_card;
END;
$$;

REVOKE ALL ON FUNCTION ensure_loyalty_card() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ensure_loyalty_card() TO authenticated;

CREATE OR REPLACE FUNCTION admin_grant_loyalty_stamp(p_card_code text, p_program_id uuid, p_stamps integer DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card loyalty_cards;
  v_program loyalty_programs;
  v_new_count integer;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Administratorberechtigung.';
  END IF;

  IF p_stamps IS NULL OR p_stamps < 1 OR p_stamps > 20 THEN
    RAISE EXCEPTION 'Ungültige Stempelanzahl.';
  END IF;

  SELECT * INTO v_card
  FROM loyalty_cards
  WHERE upper(card_code) = upper(trim(p_card_code))
    AND is_active;

  IF v_card.id IS NULL THEN
    RAISE EXCEPTION 'Diese Stempelkarte ist unbekannt oder gesperrt.';
  END IF;

  SELECT * INTO v_program
  FROM loyalty_programs
  WHERE id = p_program_id
    AND is_active;

  IF v_program.id IS NULL THEN
    RAISE EXCEPTION 'Dieses Stempelprogramm ist unbekannt oder deaktiviert.';
  END IF;

  INSERT INTO loyalty_progress (user_id, program_id, current_stamps, updated_at)
  VALUES (v_card.user_id, v_program.id, p_stamps, now())
  ON CONFLICT (user_id, program_id) DO UPDATE
  SET current_stamps = loyalty_progress.current_stamps + p_stamps,
      updated_at = now()
  RETURNING current_stamps INTO v_new_count;

  INSERT INTO loyalty_audit (card_id, program_id, actor_id, action, stamp_change)
  VALUES (v_card.id, v_program.id, auth.uid(), 'grant_stamp', p_stamps);

  RETURN jsonb_build_object(
    'current_stamps', v_new_count,
    'stamp_goal', v_program.stamp_goal
  );
END;
$$;

REVOKE ALL ON FUNCTION admin_grant_loyalty_stamp(text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_grant_loyalty_stamp(text, uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION admin_redeem_loyalty_card(p_card_code text, p_program_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card loyalty_cards;
  v_program loyalty_programs;
  v_progress loyalty_progress;
  v_new_count integer;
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

  SELECT * INTO v_program
  FROM loyalty_programs
  WHERE id = p_program_id
    AND is_active;

  IF v_program.id IS NULL THEN
    RAISE EXCEPTION 'Dieses Stempelprogramm ist unbekannt oder deaktiviert.';
  END IF;

  SELECT * INTO v_progress
  FROM loyalty_progress
  WHERE user_id = v_card.user_id
    AND program_id = v_program.id;

  IF v_progress.user_id IS NULL OR v_progress.current_stamps < v_program.stamp_goal THEN
    RAISE EXCEPTION 'Die Karte hat noch keine verfügbare vollständige Belohnung.';
  END IF;

  v_new_count := v_progress.current_stamps - v_program.stamp_goal;

  UPDATE loyalty_progress
  SET current_stamps = v_new_count,
      updated_at = now()
  WHERE user_id = v_card.user_id
    AND program_id = v_program.id;

  INSERT INTO loyalty_audit (card_id, program_id, actor_id, action, stamp_change)
  VALUES (v_card.id, v_program.id, auth.uid(), 'redeem', -v_program.stamp_goal);

  RETURN jsonb_build_object(
    'current_stamps', v_new_count,
    'stamp_goal', v_program.stamp_goal,
    'redeemed', true
  );
END;
$$;

REVOKE ALL ON FUNCTION admin_redeem_loyalty_card(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_redeem_loyalty_card(text, uuid) TO authenticated;
