-- =================================================================
-- QUERIES PARA ACTUALIZAR FUNCIONES DE USUARIO EN SUPABASE
-- Copia y pega todo el contenido de este archivo en el Editor de SQL de Supabase y ejecútalo.
-- Esto actualizará las funciones para que funcionen con la nueva columna "tienda_id".
-- =================================================================

-- Primero, eliminamos las funciones antiguas para evitar conflictos.
-- No te preocupes, las volveremos a crear a continuación.
DROP FUNCTION IF EXISTS public.create_user_with_store(text, text, text, text, integer);
DROP FUNCTION IF EXISTS public.update_user(integer, text, text, text, text, integer);
DROP FUNCTION IF EXISTS public.delete_user(integer);


-- =================================================================
-- FUNCIÓN 1: CREAR NUEVO USUARIO (create_user_with_store)
-- =================================================================
-- Actualizada para aceptar 'p_tienda_id'.
-- Los administradores tendrán un 'tienda_id' nulo.

CREATE OR REPLACE FUNCTION public.create_user_with_store(
    p_name text,
    p_username text,
    p_password text,
    p_role text,
    p_tienda_id integer DEFAULT NULL -- Parámetro para la tienda, es opcional.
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


-- =================================================================
-- FUNCIÓN 2: ACTUALIZAR USUARIO (update_user)
-- =================================================================
-- Actualizada para aceptar y modificar 'p_tienda_id'.
-- La contraseña sigue siendo opcional.

CREATE OR REPLACE FUNCTION public.update_user(
    p_user_id integer,
    p_name text,
    p_username text,
    p_role text,
    p_password text DEFAULT NULL,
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
    tienda_id = p_tienda_id,
    -- Solo actualiza la contraseña si se proporciona una nueva (no está en blanco)
    password = COALESCE(NULLIF(p_password, ''), password)
  WHERE id = p_user_id;
END;
$$;


-- =================================================================
-- FUNCIÓN 3: ELIMINAR USUARIO (delete_user)
-- =================================================================
-- Esta función no necesita cambios, pero la incluimos para mantener todo junto.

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
-- PERMISOS
-- =================================================================
-- Otorga permisos para que estas nuevas funciones puedan ser llamadas desde la aplicación.

GRANT EXECUTE ON FUNCTION public.create_user_with_store(text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user(integer, text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user(integer) TO authenticated;

-- Mensaje de finalización. Si ves esto, todo ha ido bien.
SELECT 'Funciones de usuario actualizadas correctamente.';
