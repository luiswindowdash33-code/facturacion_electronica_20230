-- ====================================================================
-- PASO 1: LIMPIEZA FINAL Y EXHAUSTIVA POR SEGURIDAD
-- ====================================================================
DROP TRIGGER IF EXISTS on_invoice_insert_record_kardex ON public."FACTURACION SUNAT";
DROP TRIGGER IF EXISTS on_invoice_item_insert_update_kardex ON public."DETALLE_PRODUCTOS";
DROP TRIGGER IF EXISTS trigger_kardex_update_from_details ON public."DETALLE_PRODUCTOS";
DROP FUNCTION IF EXISTS public.record_invoice_kardex_movements();
DROP FUNCTION IF EXISTS public.update_kardex_on_item_insert();
DROP FUNCTION IF EXISTS public.kardex_manager_on_item_sale();

-- ====================================================================
-- PASO 2: CREACIÓN DEL MECANISMO AUTOMÁTICO Y DEFINITIVO
-- ====================================================================

CREATE OR REPLACE FUNCTION public.kardex_manager_on_item_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_product_id BIGINT;
    v_costo_unitario NUMERIC;
    v_tienda_id INT;
    v_quantity_change INT;
    v_movement_type TEXT;
    new_stock INT;
    serie_prefix TEXT;
BEGIN
    -- 1. Determinar el tipo de movimiento.
    IF NEW.serie_correlativo_factura LIKE 'F%' OR NEW.serie_correlativo_factura LIKE 'B%' THEN
        v_movement_type := 'venta';
        v_quantity_change := -NEW.cantidad;
    ELSIF NEW.serie_correlativo_factura LIKE 'FF%' OR NEW.serie_correlativo_factura LIKE 'BB%' THEN
        v_movement_type := 'devolucion';
        v_quantity_change := NEW.cantidad;
    ELSE
        RETURN NEW;
    END IF;

    -- 2. Extraer el prefijo de la serie para encontrar la tienda.
    serie_prefix := substring(NEW.serie_correlativo_factura from 2 for (length(NEW.serie_correlativo_factura) - 4));
    IF serie_prefix LIKE 'F%' OR serie_prefix LIKE 'B%' THEN
        serie_prefix := substring(serie_prefix from 2);
    END IF;

    -- 3. Obtener el ID de la tienda usando el prefijo.
    SELECT id INTO v_tienda_id FROM public.empresas WHERE serie_prefijo = serie_prefix LIMIT 1;
    
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    -- 4. Búsqueda precisa del producto por CÓDIGO y TIENDA.
    SELECT id, costo_unitario 
    INTO v_product_id, v_costo_unitario
    FROM public.products 
    WHERE code = NEW.codigo_producto AND tienda_id = v_tienda_id
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    -- 5. Actualizar el stock del producto.
    UPDATE public.products
    SET stock = stock + v_quantity_change
    WHERE id = v_product_id
    RETURNING stock INTO new_stock;

    -- 6. Insertar el movimiento en el Kardex.
    INSERT INTO public.inventory_movements (
        product_id, movement_type, quantity, stock_after_movement, 
        related_invoice, costo_unitario_al_momento, tienda_id
    ) VALUES (
        v_product_id, v_movement_type, v_quantity_change, new_stock, 
        NEW.serie_correlativo_factura, v_costo_unitario, v_tienda_id
    );

    RETURN NEW;
END;
$$;

-- Crear el ÚNICO trigger que se encargará de todo.
CREATE TRIGGER trigger_kardex_update_from_details
AFTER INSERT ON public."DETALLE_PRODUCTOS"
FOR EACH ROW
EXECUTE FUNCTION public.kardex_manager_on_item_sale();
