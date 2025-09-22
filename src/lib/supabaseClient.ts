
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://anwtbacaozvwcoidircn.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE0MDQ3NjksImV4cCI6MjA2Njk4MDc2OX0.57NMXjxLowHfAGEJhD8XpYJbQvtg2q1rnN3zb0Zss8o';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MTQwNDc2OSwiZXhwIjoyMDY2OTgwNzY5fQ.L--g2h-aCin9k8I3a3IbW2Vz2sIQ_LzwtLg48sY3f8c';

// Este cliente es seguro para usar en el código del lado del cliente.
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Crea un cliente de Supabase para usar en el lado del servidor.
 * Este cliente puede, opcionalmente, usar la clave de servicio para saltarse las políticas de RLS.
 * ¡ÚSESE CON PRECAUCIÓN! Solo para operaciones administrativas donde la seguridad se maneja en el código.
 * @param useServiceKey - Si es true, usará la clave de servicio para tener privilegios de administrador.
 * @returns Un cliente de Supabase.
 */
export function createSupabaseServerClient(useServiceKey = false) {
  if (useServiceKey) {
    if (!supabaseServiceRoleKey) {
        // En un entorno de producción real, esto lanzaría un error.
        // Para desarrollo, podríamos caer de nuevo a la anon key, pero es mejor ser estrictos.
        console.error("ADVERTENCIA: La clave de servicio de Supabase no está configurada. Las operaciones que la requieran podrían fallar.");
        // Devolvemos el cliente con la anon key para no romper la app, pero la operación fallará si RLS la bloquea.
        return createClient(supabaseUrl, supabaseAnonKey);
    }
    return createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  // Por defecto, siempre el cliente seguro con la clave anónima.
  return createClient(supabaseUrl, supabaseAnonKey);
}
