
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://szwohgtsyymoeayxxcvz.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6d29oZ3RzeXltb2VheXh4Y3Z6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA3NDYwMzYsImV4cCI6MjA3NjMyMjAzNn0.o_7QMVg9dzMugKk5onJbMufOGI2qXZ1JGcA3F5WwOXE';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6d29oZ3RzeXltb2VheXh4Y3Z6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDc0NjAzNiwiZXhwIjoyMDc2MzIyMDM2fQ.8J4KgJcWl-HtKrIdHIUxL8gr3_TP-7BY5-8lnG2mCfs';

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
      // En lugar de devolver un cliente que fallará silenciosamente, lanzamos un error claro.
      throw new Error("ADVERTENCIA: La clave de servicio de Supabase (SUPABASE_SERVICE_ROLE_KEY) no está configurada en las variables de entorno del servidor.");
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
