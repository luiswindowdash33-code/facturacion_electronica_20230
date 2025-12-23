
CREATE OR REPLACE FUNCTION public.create_product_with_stock(
    p_code text,
    p_description text,
    p_price numeric,
    p_igv_type text,
    p_category text,
    p_costo_unitario numeric,
    p_tienda_id bigint,
    p_stock_inicial integer,
    p_unit_cod text,
    p_box_units integer,
    p_box_price numeric,
    p_url_imagen TEXT DEFAULT NULL
)
RETURNS void
LANGUAGE 'plpgsql'
AS $BODY$
DECLARE
    v_product_id BIGINT;
BEGIN
    -- Insertar el nuevo producto y obtener su ID
    INSERT INTO public.products(code, description, price, igv_type, category, costo_unitario, tienda_id, unit_cod, box_units, box_price, url_imagen)
    VALUES (p_code, p_description, p_price, p_igv_type, p_category, p_costo_unitario, p_tienda_id, p_unit_cod, p_box_units, p_box_price, p_url_imagen)
    RETURNING id INTO v_product_id;

    -- Si hay un stock inicial, registrar el movimiento de inventario
    IF p_stock_inicial IS NOT NULL AND p_stock_inicial <> 0 THEN
        INSERT INTO public.inventory_movements(product_id, quantity, movement_type, related_invoice, stock_after_movement, costo_unitario_al_momento, tienda_id)
        VALUES (v_product_id, p_stock_inicial, 'stock_inicial', 'Stock Inicial', p_stock_inicial, p_costo_unitario, p_tienda_id);
        
        -- Actualizar el stock en la tabla de productos
        UPDATE public.products
        SET stock = p_stock_inicial
        WHERE id = v_product_id;
    ELSE
        -- Si no hay stock inicial, asegurarse que el stock sea 0
        UPDATE public.products
        SET stock = 0
        WHERE id = v_product_id;
    END IF;
END;
$BODY$;
