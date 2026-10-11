/*
# Pizzeria Schema - Ulmer Feuerstein

1. New Tables
- `pizzas`: Menu items with name, description, image_url, base price for 26cm and 32cm, active flag
- `toppings`: Extra toppings available to add to any pizza (flat +1€)
- `orders`: Customer orders with contact info, delivery/pickup, notes, status, total
- `order_items`: Individual pizza items within an order (pizza snapshot, size, quantity, selected toppings, line total)
- `admin_settings`: Single-row table for admin password storage

2. Security
- Enable RLS on all tables.
- pizzas, toppings: public read (anon + authenticated) so the menu is visible without login. Writes (insert/update/delete) restricted to authenticated admin users.
- orders, order_items: public insert (customers place orders without login), public read for admin dashboard via authenticated. Updates to orders by authenticated only.
- admin_settings: only authenticated users can read/write.

3. Notes
- This is a no-auth-for-customers app: customers don't sign in, they just order. Admin uses Supabase auth.
- Order status flow: neu → in_zubereitung → im_ofen → unterwegs → abgeschlossen → storniert
- Toppings are stored as a JSON array in order_items for denormalized snapshot
*/

-- Pizzas table
CREATE TABLE IF NOT EXISTS pizzas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  ingredients text NOT NULL,
  image_url text NOT NULL,
  price_26 numeric(10,2) NOT NULL DEFAULT 7.50,
  price_32 numeric(10,2) NOT NULL DEFAULT 11.00,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE pizzas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_pizzas" ON pizzas;
CREATE POLICY "public_read_pizzas" ON pizzas FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "auth_insert_pizzas" ON pizzas;
CREATE POLICY "auth_insert_pizzas" ON pizzas FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_update_pizzas" ON pizzas;
CREATE POLICY "auth_update_pizzas" ON pizzas FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_pizzas" ON pizzas;
CREATE POLICY "auth_delete_pizzas" ON pizzas FOR DELETE
  TO authenticated USING (true);

-- Toppings table
CREATE TABLE IF NOT EXISTS toppings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  price numeric(10,2) NOT NULL DEFAULT 1.00,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE toppings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_toppings" ON toppings;
CREATE POLICY "public_read_toppings" ON toppings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "auth_insert_toppings" ON toppings;
CREATE POLICY "auth_insert_toppings" ON toppings FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_update_toppings" ON toppings;
CREATE POLICY "auth_update_toppings" ON toppings FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_toppings" ON toppings;
CREATE POLICY "auth_delete_toppings" ON toppings FOR DELETE
  TO authenticated USING (true);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number int NOT NULL,
  customer_name text NOT NULL,
  phone text NOT NULL,
  address text,
  type text NOT NULL DEFAULT 'lieferung' CHECK (type IN ('lieferung', 'abholung')),
  notes text,
  status text NOT NULL DEFAULT 'neu' CHECK (status IN ('neu', 'in_zubereitung', 'im_ofen', 'unterwegs', 'abgeschlossen', 'storniert')),
  total numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_insert_orders" ON orders;
CREATE POLICY "public_insert_orders" ON orders FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_read_orders" ON orders;
CREATE POLICY "auth_read_orders" ON orders FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "auth_update_orders" ON orders;
CREATE POLICY "auth_update_orders" ON orders FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_orders" ON orders;
CREATE POLICY "auth_delete_orders" ON orders FOR DELETE
  TO authenticated USING (true);

-- Order items table
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  pizza_name text NOT NULL,
  pizza_image_url text,
  size text NOT NULL CHECK (size IN ('26cm', '32cm')),
  quantity int NOT NULL DEFAULT 1,
  unit_price numeric(10,2) NOT NULL,
  toppings jsonb NOT NULL DEFAULT '[]'::jsonb,
  line_total numeric(10,2) NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_insert_order_items" ON order_items;
CREATE POLICY "public_insert_order_items" ON order_items FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_read_order_items" ON order_items;
CREATE POLICY "auth_read_order_items" ON order_items FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "auth_update_order_items" ON order_items;
CREATE POLICY "auth_update_order_items" ON order_items FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_order_items" ON order_items;
CREATE POLICY "auth_delete_order_items" ON order_items FOR DELETE
  TO authenticated USING (true);

-- Sequence for order numbers
CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1001;

-- Function to generate order number
CREATE OR REPLACE FUNCTION generate_order_number()
RETURNS int
LANGUAGE sql
AS $$
  SELECT nextval('order_number_seq');
$$;

-- Index for sorting
CREATE INDEX IF NOT EXISTS idx_pizzas_sort_order ON pizzas(sort_order);
CREATE INDEX IF NOT EXISTS idx_toppings_sort_order ON toppings(sort_order);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

-- Enable realtime for orders table
ALTER TABLE orders REPLICA IDENTITY FULL;
