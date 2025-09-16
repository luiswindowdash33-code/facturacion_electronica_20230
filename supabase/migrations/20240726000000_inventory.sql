-- Primero, borramos la función y el trigger si existen, para empezar de limpio.
DROP TRIGGER IF EXISTS on_detalle_productos_insert ON "public"."DETALLE_PRODUCTOS";
DROP FUNCTION IF EXISTS public.handle_stock_update();

-- Creamos la función que se encargará de la lógica de inventario
CREATE OR REPLACE FUNCTION public.handle_stock_update()
RETURNS TRIGGER AS $$
DECLARE
  v_product_id INT;
  v_movement_type TEXT;
  v_quantity_change INT;
  v_related_document TEXT;
  v_is_credit_note BOOLEAN;
  current_stock INT;
BEGIN
  -- 1. Determinar el ID del producto
  SELECT id INTO v_product_id
  FROM public.products
  WHERE code = NEW.codigo_producto;

  -- Si no encontramos el producto, no hacemos nada.
  IF v_product_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- 2. Determinar si es una Nota de Crédito para ajustar el tipo de movimiento y la cantidad
  SELECT tipo_comprobante = '07' INTO v_is_credit_note
  FROM "public"."FACTURACION SUNAT"
  WHERE serie_correlativo = NEW.serie_correlativo_factura;
  
  IF v_is_credit_note THEN
    v_movement_type := 'devolucion';
    v_quantity_change := NEW.cantidad; -- Cantidad ya viene positiva de la NC, es una entrada de stock.
    v_related_document := 'NC: ' || NEW.serie_correlativo_factura;
  ELSE
    v_movement_type := 'venta';
    v_quantity_change := -NEW.cantidad; -- Es una venta, así que la cantidad es negativa (salida de stock).
    v_related_document := 'Venta: ' || NEW.serie_correlativo_factura;
  END IF;

  -- 3. Actualizar el stock en la tabla de productos
  UPDATE public.products
  SET stock = stock + v_quantity_change
  WHERE id = v_product_id
  RETURNING stock INTO current_stock;

  -- 4. Insertar el movimiento en la tabla de historial (Kardex)
  INSERT INTO public.inventory_movements (product_id, movement_type, quantity, related_invoice, stock_after_movement, created_at)
  VALUES (v_product_id, v_movement_type, v_quantity_change, v_related_document, current_stock, timezone('utc', now()));

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Creamos el Trigger que se dispara después de insertar en DETALLE_PRODUCTOS
CREATE TRIGGER on_detalle_productos_insert
AFTER INSERT ON "public"."DETALLE_PRODUCTOS"
FOR EACH ROW
EXECUTE FUNCTION public.handle_stock_update();
