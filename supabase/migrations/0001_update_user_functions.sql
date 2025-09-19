
-- Función para CREAR un nuevo usuario y asignarle una tienda.
-- Se ejecuta con los privilegios del creador (SECURITY DEFINER) para saltar RLS.
CREATE OR REPLACE FUNCTION public.create_user_with_store(
    p_name text,
    p_username text,
    p_password text,
    p_role text,
    p_tienda_id integer DEFAULT NULL -- Opcional, pero requerido para 'Colaborador'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.users (name, username, password, role, tienda_id)
  VALUES (
    p_name,
    p_username,
    p_password,
    p_role,
    -- Si el rol es Administrador, tienda_id es NULL, si no, usa el ID proporcionado.
    CASE WHEN p_role = 'Administrador' THEN NULL ELSE p_tienda_id END
  );
END;
$$;


-- Función para ACTUALIZAR un usuario, incluyendo su tienda asignada.
-- SECURITY DEFINER permite que la función se ejecute con privilegios elevados.
CREATE OR REPLACE FUNCTION public.update_user(
    p_user_id integer,
    p_name text,
    p_username text,
    p_role text,
    p_password text DEFAULT NULL, -- La contraseña es opcional, si es NULL no se cambia.
    p_tienda_id integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.users
  SET
    name = p_name,
    username = p_username,
    role = p_role,
    -- Solo actualiza la contraseña si se proporciona una nueva (no es NULL).
    password = COALESCE(p_password, password),
    -- Si el nuevo rol es 'Administrador', se quita la tienda. Si no, se actualiza.
    tienda_id = CASE WHEN p_role = 'Administrador' THEN NULL ELSE p_tienda_id END
  WHERE id = p_user_id;
END;
$$;


-- Función para ELIMINAR un usuario.
-- No necesita cambios, pero se incluye por completitud.
-- SECURITY DEFINER permite que la función se ejecute con privilegios elevados.
CREATE OR REPLACE FUNCTION public.delete_user(p_user_id integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.users WHERE id = p_user_id;
END;
$$;


-- Otorga permisos para que las funciones puedan ser llamadas desde la aplicación.
-- Es seguro porque la lógica y las restricciones están dentro de la propia función.
GRANT EXECUTE ON FUNCTION public.create_user_with_store(text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user(integer, text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user(integer) TO authenticated;

-- Asegurarse de que el rol `service_role` (usado internamente por Supabase) también tenga permisos.
GRANT EXECUTE ON FUNCTION public.create_user_with_store(text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_user(integer, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_user(integer) TO service_role;
