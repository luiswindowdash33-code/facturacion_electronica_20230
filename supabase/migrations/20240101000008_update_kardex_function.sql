
-- Actualiza la función para registrar movimientos de Kardex desde facturas, boletas y notas de crédito.
-- Esta función es llamada por un trigger en la tabla "FACTURACION SUNAT".

CREATE OR REPLACE FUNCTION public.record_invoice_kardex_movements()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_invoice_type TEXT;
    v_tienda_id INT;
    item RECORD;
    v_quantity_change INT;
    v_movement_type TEXT;
    new_stock INT;
    v_serie_correlativo TEXT;
BEGIN
    -- Obtenemos el serie_correlativo del nuevo registro insertado
    v_serie_correlativo := NEW.serie_correlativo;
    v_invoice_type := NEW.tipo_comprobante;

    -- 1. Obtenemos la tienda_id del primer producto en el detalle.
    -- Asumimos que todos los productos de un comprobante pertenecen a la misma tienda.
    SELECT p.tienda_id
    INTO v_tienda_id
    FROM public."DETALLE_PRODUCTOS" dp
    JOIN public.products p ON dp.codigo_producto = p.code
    WHERE dp.serie_correlativo_factura = v_serie_correlativo
    LIMIT 1;

    -- Si no se encuentra una tienda, puede ser una factura sin items o un error. Salimos.
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    -- 2. Determinar el tipo de movimiento según el comprobante
    IF v_invoice_type = '01' OR v_invoice_type = '03' THEN
        v_movement_type := 'venta';
    ELSIF v_invoice_type = '07' THEN
        v_movement_type := 'devolucion';
    ELSE
        -- No es un tipo de documento que afecte el stock (ej: nota de débito)
        RETURN NEW;
    END IF;

    -- 3. Iterar sobre cada producto del comprobante
    FOR item IN
        SELECT
            dp.cantidad,
            p.id AS product_id,
            p.costo_unitario
        FROM public."DETALLE_PRODUCTOS" dp
        JOIN public.products p ON dp.codigo_producto = p.code AND p.tienda_id = v_tienda_id
        WHERE dp.serie_correlativo_factura = v_serie_correlativo
    LOOP
        -- 4. Calcular el cambio de cantidad (negativo para ventas, positivo para devoluciones)
        IF v_movement_type = 'venta' THEN
            v_quantity_change := -item.cantidad;
        ELSE -- devolucion
            v_quantity_change := item.cantidad;
        END IF;

        -- 5. Actualizar el stock del producto
        UPDATE public.products
        SET stock = stock + v_quantity_change
        WHERE id = item.product_id
        RETURNING stock INTO new_stock;

        -- 6. Insertar el movimiento en el Kardex
        INSERT INTO public.inventory_movements (
            product_id,
            movement_type,
            quantity,
            stock_after_movement,
            related_invoice,
            costo_unitario_al_momento,
            tienda_id
        )
        VALUES (
            item.product_id,
            v_movement_type,
            v_quantity_change,
            new_stock,
            v_serie_correlativo,
            item.costo_unitario, -- Usamos el costo actual del producto al momento de la transacción
            v_tienda_id
        );
    END LOOP;
    
    RETURN NEW;
END;
$$;


-- Nos aseguramos que el trigger exista y esté correctamente configurado
-- para llamar a la función CADA VEZ que se inserte una fila en "FACTURACION SUNAT".
DROP TRIGGER IF EXISTS on_invoice_insert_record_kardex ON public."FACTURACION SUNAT";
CREATE TRIGGER on_invoice_insert_record_kardex
AFTER INSERT ON public."FACTURACION SUNAT"
FOR EACH ROW
EXECUTE FUNCTION public.record_invoice_kardex_movements();
