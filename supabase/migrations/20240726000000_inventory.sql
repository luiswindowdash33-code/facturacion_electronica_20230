-- 1. Asegurarse que la tabla 'inventory_movements' exista con las columnas correctas.
-- Como el usuario ya la creó, solo se añade la función y el trigger.

-- 2. Crear la función que maneja la lógica de actualización de stock.
create or replace function public.handle_stock_update()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Restar el stock del producto vendido
  update public.products
  set stock = stock - new.cantidad
  where id = new.product_id;

  -- Registrar el movimiento de salida en la tabla de movimientos (kardex)
  insert into public.inventory_movements (product_id, type, quantity, reason, stock_after_movement)
  values (
    new.product_id,
    'venta',
    -new.cantidad, -- Se guarda la cantidad en negativo para salidas
    'Venta Doc: ' || new.serie_correlativo_factura,
    (select stock from public.products where id = new.product_id) -- Stock resultante
  );

  return new;
end;
$$;

-- 3. Crear el trigger que se activa después de insertar en DETALLE_PRODUCTOS.
-- Se asegura de que el trigger no exista antes de crearlo.
drop trigger if exists on_invoice_item_insert_update_stock on public."DETALLE_PRODUCTOS";
create trigger on_invoice_item_insert_update_stock
  after insert on public."DETALLE_PRODUCTOS"
  for each row
  execute function public.handle_stock_update();

-- 4. (Opcional pero recomendado) Asegurarse que el usuario de supabase (anon) no pueda llamar la función directamente.
revoke execute on function public.handle_stock_update() from anon, authenticated;