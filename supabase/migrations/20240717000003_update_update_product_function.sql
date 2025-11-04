
-- PASO 1: Eliminar las funciones conflictivas existentes.
-- Es normal si una de estas líneas da un error de que no existe la función, el script continuará.
DROP FUNCTION IF EXISTS public.update_product(bigint, text, text, numeric, text, text, numeric, integer, numeric, integer, text);
DROP FUNCTION IF EXISTS public.update_product(bigint, text, text, numeric, text, text, numeric, integer, numeric, integer);


-- PASO 2: Crear la única versión correcta y actualizada de la función.
CREATE OR REPLACE FUNCTION public.update_product(
    p_id BIGINT,
    p_code TEXT,
    p_description TEXT,
    p_price NUMERIC,
    p_igv_type TEXT,
    p_category TEXT,
    p_costo_unitario NUMERIC,
    p_box_units INT,
    p_box_price NUMERIC,
    p_tienda_id INT,
    p_unit_cod TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE public.products
    SET
        code = p_code,
        description = p_description,
        price = p_price,
        igv_type = p_igv_type,
        category = p_category,
        costo_unitario = p_costo_unitario,
        box_units = p_box_units,
        box_price = p_box_price,
        tienda_id = p_tienda_id,
        unit_cod = p_unit_cod
    WHERE
        id = p_id;
END;
$$;
