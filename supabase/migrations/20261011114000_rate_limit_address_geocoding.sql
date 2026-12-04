CREATE TABLE IF NOT EXISTS delivery_address_check_limits (
  client_hash text NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_delivery_check_limits_client_time
  ON delivery_address_check_limits (client_hash, checked_at DESC);
ALTER TABLE delivery_address_check_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON delivery_address_check_limits FROM anon, authenticated;

CREATE OR REPLACE FUNCTION consume_delivery_address_check_quota(p_client_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() <> 'service_role' OR length(p_client_hash) <> 64 THEN
    RAISE EXCEPTION 'Nicht autorisiert.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_client_hash, 0));
  IF (SELECT count(*) FROM delivery_address_check_limits
      WHERE client_hash = p_client_hash AND checked_at > now() - interval '1 hour') >= 15 THEN
    RETURN false;
  END IF;
  INSERT INTO delivery_address_check_limits (client_hash) VALUES (p_client_hash);
  DELETE FROM delivery_address_check_limits WHERE checked_at < now() - interval '1 day';
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION consume_delivery_address_check_quota(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION consume_delivery_address_check_quota(text) TO service_role;
