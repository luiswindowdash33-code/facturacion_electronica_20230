
-- Nueva función para buscar registros de error de manera eficiente
create
or replace function check_for_error_log (
  p_serie_correlativo text,
  p_submission_time timestamptz
) returns table (error_details json) as $$
begin
  return query
  select
    le.error_details
  from
    public.log_errores_sunat as le
  where
    le.created_at >= p_submission_time and
    le.error_details ->> 'documento' = p_serie_correlativo
  limit 1;
end;
$$ language plpgsql;
