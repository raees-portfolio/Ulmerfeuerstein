DO $$
DECLARE
  v_definition text;
  v_old text := 'THEN v_delivery_instructions ELSE';
  v_new text := 'THEN left(trim(COALESCE(p_order ->> ''delivery_instructions'', '''')), 240) ELSE';
BEGIN
  SELECT pg_get_functiondef('public.place_order(jsonb,jsonb)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected delivery-instructions expression was not found in place_order.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$$;
