/*
# Enable realtime for orders table

1. Changes
- Adds `orders` and `order_items` tables to the `supabase_realtime` publication so changes are pushed to subscribed clients.
- This enables the admin dashboard to receive live updates when new orders come in.
*/

ALTER PUBLICATION supabase_realtime ADD TABLE orders;
ALTER PUBLICATION supabase_realtime ADD TABLE order_items;
