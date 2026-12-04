CREATE OR REPLACE FUNCTION admin_delete_menu_item(p_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Administratorberechtigung.';
  END IF;
  IF p_item_id IS NULL THEN
    RAISE EXCEPTION 'Ungültiges Gericht.';
  END IF;
  DELETE FROM menu_item_variants WHERE menu_item_id = p_item_id;
  DELETE FROM menu_items WHERE id = p_item_id;
END;
$$;

REVOKE ALL ON FUNCTION admin_delete_menu_item(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_delete_menu_item(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION admin_delete_menu_category(p_category_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item_ids uuid[];
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Keine Administratorberechtigung.';
  END IF;
  IF p_category_id IS NULL THEN
    RAISE EXCEPTION 'Ungültige Kategorie.';
  END IF;

  SELECT array_agg(id) INTO v_item_ids
  FROM menu_items
  WHERE category_id = p_category_id;

  IF v_item_ids IS NOT NULL THEN
    DELETE FROM menu_item_variants WHERE menu_item_id = ANY(v_item_ids);
  END IF;
  DELETE FROM menu_items WHERE category_id = p_category_id;
  DELETE FROM menu_categories WHERE id = p_category_id;
END;
$$;

REVOKE ALL ON FUNCTION admin_delete_menu_category(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_delete_menu_category(uuid) TO authenticated;
