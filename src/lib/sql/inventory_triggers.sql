
-- 1. Create the inventory movements table (Kardex)
CREATE TABLE IF NOT EXISTS inventory_movements (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
    movement_type TEXT NOT NULL, -- e.g., 'venta', 'compra', 'ajuste', 'devolucion_cliente'
    quantity INT NOT NULL, -- Negative for sales/adjustments out, positive for purchases/returns
    stock_after_movement INT NOT NULL,
    reason TEXT,
    reference_document TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create the function to handle stock updates and record movements
CREATE OR REPLACE FUNCTION handle_stock_update()
RETURNS TRIGGER AS $$
DECLARE
    v_product_id BIGINT;
    current_stock INT;
    new_stock INT;
BEGIN
    -- Find the product_id from the products table using the product code from the new invoice item
    SELECT id INTO v_product_id FROM products WHERE code = NEW.codigo_producto;

    -- If product is not found, do nothing.
    IF v_product_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Get the current stock of the product
    SELECT stock INTO current_stock FROM products WHERE id = v_product_id;

    -- Calculate the new stock
    -- The quantity from DETALLE_PRODUCTOS is always positive, so we subtract it.
    -- For credit notes, the quantity will be negative, so subtracting it will correctly add it back to stock.
    new_stock := current_stock - NEW.cantidad;

    -- Update the stock in the products table
    UPDATE products SET stock = new_stock WHERE id = v_product_id;

    -- Insert the movement into the inventory_movements table
    INSERT INTO inventory_movements (
        product_id,
        movement_type,
        quantity,
        stock_after_movement,
        reason,
        reference_document
    )
    VALUES (
        v_product_id,
        CASE 
            WHEN NEW.cantidad > 0 THEN 'venta'
            ELSE 'devolucion_cliente'
        END,
        -NEW.cantidad, -- Store the quantity as negative for sales, positive for returns
        new_stock,
        CASE 
            WHEN NEW.cantidad > 0 THEN 'Salida por venta'
            ELSE 'Ingreso por Nota de Crédito'
        END,
        NEW.serie_correlativo_factura
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- 3. Create the trigger to execute the function after a new invoice item is inserted
-- First, drop the trigger if it already exists to avoid errors on re-run
DROP TRIGGER IF EXISTS on_detalle_productos_insert ON "DETALLE_PRODUCTOS";

-- Then, create the new trigger
CREATE TRIGGER on_detalle_productos_insert
AFTER INSERT ON "DETALLE_PRODUCTOS"
FOR EACH ROW
EXECUTE FUNCTION handle_stock_update();
