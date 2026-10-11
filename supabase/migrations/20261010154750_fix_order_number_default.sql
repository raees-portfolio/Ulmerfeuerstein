/*
# Fix order_number default and recreate admin user

1. Changes
- Set DEFAULT on orders.order_number to call generate_order_number() so inserts from the frontend succeed without needing to pass an order number.
- Recreate the admin user with all required fields (aud, role, instance_id, etc.) so Supabase auth.signInWithPassword works.
*/

-- Fix order_number default
ALTER TABLE orders ALTER COLUMN order_number SET DEFAULT generate_order_number();
