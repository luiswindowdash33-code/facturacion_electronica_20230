
-- Función para actualizar el correlativo de facturas y boletas
create or replace function public.actualizar_correlativo(p_tipo_documento text, p_sucursal_id text)
returns void as $$
begin
  -- Intentamos insertar una nueva fila si no existe
  insert into public.series_correlativos (tipo_documento, sucursal_id, serie, correlativo_actual)
  values (p_tipo_documento, p_sucursal_id, 1, 1)
  -- Si ya existe un contador para este tipo y sucursal, en lugar de fallar, actualizamos el existente
  on conflict (tipo_documento, serie, sucursal_id) do update
  set correlativo_actual = series_correlativos.correlativo_actual + 1;
end;
$$ language plpgsql;

-- Función para actualizar el correlativo de Notas de Crédito
create or replace function public.actualizar_correlativo_nc(p_tipo_documento text, p_serie_prefijo text, p_sucursal_id text)
returns void as $$
declare
  v_serie integer;
begin
  -- Determinar la serie basada en el prefijo (FC o BC)
  -- Por ahora asumimos serie 1, pero esto podría cambiar si se necesita F002, etc.
  v_serie := 1;

  -- Intentamos insertar una nueva fila si no existe para la combinación
  insert into public.series_correlativos (tipo_documento, sucursal_id, serie, correlativo_actual, serie_prefijo)
  values (p_tipo_documento, p_sucursal_id, v_serie, 1, p_serie_prefijo)
  -- Si ya existe, actualizamos el correlativo
  on conflict (tipo_documento, serie_prefijo, sucursal_id) do update
  set correlativo_actual = series_correlativos.correlativo_actual + 1;
end;
$$ language plpgsql;

-- Otorgamos permisos para que el rol 'anon' (el que usa la app) pueda ejecutar las funciones
grant execute on function public.actualizar_correlativo(text, text) to anon;
grant execute on function public.actualizar_correlativo_nc(text, text, text) to anon;

