WITH parsed_addresses AS (
  SELECT id,
    regexp_match(
      trim(address),
      '^(.+)[[:space:]]+([0-9]{1,5}(?:[A-Za-z]|/[0-9]{1,5}[A-Za-z]?)?)[[:space:]]*,[[:space:]]*([0-9]{5})[[:space:]]+(.+)$'
    ) AS parts
  FROM profiles
  WHERE trim(COALESCE(address, '')) <> ''
    AND COALESCE(street, '') = ''
)
UPDATE profiles AS profile
SET street = trim(parsed.parts[1]),
    house_number = parsed.parts[2],
    postal_code = parsed.parts[3],
    city = trim(parsed.parts[4]),
    updated_at = now()
FROM parsed_addresses AS parsed
WHERE profile.id = parsed.id
  AND array_length(parsed.parts, 1) = 4;
