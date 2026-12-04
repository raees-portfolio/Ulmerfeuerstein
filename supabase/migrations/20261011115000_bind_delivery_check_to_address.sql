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
