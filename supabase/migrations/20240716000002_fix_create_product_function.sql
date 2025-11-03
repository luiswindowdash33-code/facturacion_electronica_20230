-- PASO 1: Eliminar la función existente para evitar conflictos de nombres de parámetros.
-- La firma de la función debe coincidir con la versión que tiene el parámetro incorrecto.
DROP FUNCTION IF EXISTS public.create_product_with_stock(text, text, numeric, text, text, numeric, integer, numeric, integer, integer, text);

-- PASO 2: Crear la función desde cero con la definición correcta y el parámetro 'p_unit_cod'.
CREATE OR REPLACE FUNCTION public.create_product_with_stock(
    p_code text,
    p_description text,
    p_price numeric,
    p_igv_type text,
    p_category text DEFAULT NULL,
    p_costo_unitario numeric DEFAULT NULL,
    p_box_units integer DEFAULT NULL,
    p_box_price numeric DEFAULT NULL,
    p_tienda_id integer DEFAULT NULL,
    p_stock_inicial integer DEFAULT 0,
    p_unit_cod text DEFAULT 'NIU' -- Parámetro corregido
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    existing_product_id BIGINT;
    original_description TEXT;
BEGIN
    -- 1. Buscar si ya existe un producto con el mismo código y tienda
    SELECT id, description INTO existing_product_id, original_description
    FROM public.products
    WHERE code = p_code AND tienda_id = p_tienda_id;

    IF existing_product_id IS NOT NULL AND original_description LIKE '[INACTIVO] %' THEN
        -- 2. SI EXISTE Y ESTÁ INACTIVO: Reactivarlo y actualizar sus datos
        UPDATE public.products
        SET
            description = p_description, -- Nueva descripción
            price = p_price,
            igv_type = p_igv_type,
            category = p_category,
            costo_unitario = p_costo_unitario,
            box_units = p_box_units,
            box_price = p_box_price,
            stock = p_stock_inicial, -- Establecer el nuevo stock inicial
            unit_cod = p_unit_cod -- Añadir la actualización del nuevo campo
        WHERE id = existing_product_id;

        -- Registrar el movimiento de stock inicial en el Kardex si es mayor a 0
        IF p_stock_inicial > 0 THEN
            INSERT INTO public.inventory_movements (product_id, movement_type, quantity, stock_after_movement, related_invoice, costo_unitario_al_momento, tienda_id)
            VALUES (existing_product_id, 'ajuste', p_stock_inicial, p_stock_inicial, 'Reactivación de producto', p_costo_unitario, p_tienda_id);
        END IF;
    ELSIF existing_product_id IS NULL THEN
        -- 3. SI NO EXISTE: Crear el producto nuevo como antes
        INSERT INTO public.products (code, description, price, igv_type, category, costo_unitario, box_units, box_price, tienda_id, stock, unit_cod)
        VALUES (p_code, p_description, p_price, p_igv_type, p_category, p_costo_unitario, p_box_units, p_box_price, p_tienda_id, p_stock_inicial, p_unit_cod)
        RETURNING id INTO existing_product_id;

        -- Registrar el stock inicial en el Kardex si es mayor a 0
        IF p_stock_inicial > 0 THEN
            INSERT INTO public.inventory_movements (product_id, movement_type, quantity, stock_after_movement, related_invoice, costo_unitario_al_momento, tienda_id)
            VALUES (existing_product_id, 'compra', p_stock_inicial, p_stock_inicial, 'Stock Inicial (Producto Nuevo)', p_costo_unitario, p_tienda_id);
        END IF;
    ELSE
        -- 4. SI EXISTE Y ESTÁ ACTIVO: Lanzar un error para evitar duplicados
        RAISE EXCEPTION 'duplicate key value violates unique constraint "products_code_tienda_id_key"';
    END IF;
END;
$$;
