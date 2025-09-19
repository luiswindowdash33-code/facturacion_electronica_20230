-- =================================================================
-- QUERIES PARA ARREGLAR LA GESTIÓN DE USUARIOS CON 'tienda_id'
-- Copia y pega todo este contenido en el Editor SQL de Supabase y ejecútalo.
-- Esto actualizará las funciones de tu base de datos.
-- =================================================================

-- Función para CREAR un nuevo usuario y asignarle una tienda.
-- Se ejecuta con los privilegios del creador para saltar RLS.
CREATE OR REPLACE FUNCTION public.create_user_with_store(
    p_name text,
    p_username text,
    p_password text,
    p_role text,
    p_tienda_id integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.users (name, username, password, role, tienda_id)
  VALUES (p_name, p_username, p_password, p_role, p_tienda_id);
END;
$$;

-- Función para ACTUALIZAR un usuario, incluyendo la tienda.
-- Se ejecuta con los privilegios del creador para saltar RLS.
CREATE OR REPLACE FUNCTION public.update_user(
    p_user_id integer,
    p_name text,
    p_username text,
    p_role text,
    p_tienda_id integer,
    p_password text DEFAULT NULL -- La contraseña es opcional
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
    tienda_id = p_tienda_id,
    -- Solo actualiza la contraseña si se proporciona una nueva
    password = COALESCE(p_password, password)
  WHERE id = p_user_id;
END;
$$;

-- Función para ELIMINAR un usuario.
-- Se ejecuta con los privilegios del creador para saltar RLS.
CREATE OR REPLACE FUNCTION public.delete_user(p_user_id integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.users WHERE id = p_user_id;
END;
$$;


-- =================================================================
-- OTORGAR PERMISOS A LAS NUEVAS FUNCIONES
-- Esto permite que tu aplicación llame a estas funciones de forma segura.
-- =================================================================

-- Primero, revocamos los permisos antiguos por si acaso.
-- (No te preocupes si dan error de que no existen, es por limpieza)
REVOKE EXECUTE ON FUNCTION public.create_user(text, text, text, text, integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.update_user(integer, text, text, text, text) FROM authenticated;

-- Otorgamos permisos a las nuevas funciones
GRANT EXECUTE ON FUNCTION public.create_user_with_store(text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user(integer, text, text, text, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user(integer) TO authenticated;
