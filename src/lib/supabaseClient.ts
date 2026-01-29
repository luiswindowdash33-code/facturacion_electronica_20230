
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("ERROR: Faltan variables de Supabase (URL y ANON_KEY). Revisa tu archivo .env");
}

// CLIENTE PARA EL NAVEGADOR (El "Salón")
// Se usa en componentes con 'use client'. Usa la llave Anon.
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Crea un cliente de Supabase para usar en el lado del servidor.
 * Este cliente puede, opcionalmente, usar la clave de servicio para saltarse las políticas de RLS.
 * @param useServiceKey - Si es true, intentará usar la clave de servicio si está disponible.
 * @returns Un cliente de Supabase.
 */
export function createSupabaseServerClient(useServiceKey = false) {
  const activeKey = useServiceKey && supabaseServiceRoleKey
    ? supabaseServiceRoleKey
    : supabaseAnonKey;
  
  if (useServiceKey && !supabaseServiceRoleKey) {
    console.warn("ADVERTENCIA: Se solicitó la clave de servicio (service_role), pero no está definida en el entorno. Se usará la clave anónima (anon).");
  }

  return createClient(supabaseUrl!, activeKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}
