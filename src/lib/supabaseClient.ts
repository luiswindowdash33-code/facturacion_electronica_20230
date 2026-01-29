
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("ERROR: Faltan variables de Supabase (URL y ANON_KEY). Revisa tu archivo .env");
}

// CLIENTE PARA EL NAVEGADOR (El "Salón")
// Seguro para usar en componentes 'use client'. Usa la llave pública (Anon).
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || 'public' }
});

// FUNCIÓN PARA CREAR CLIENTE EN EL SERVIDOR (La "Cocina")
// Se usa en Server Actions. Puede usar la llave de servicio (Role Key) para tener más permisos.
export function createSupabaseServerClient(useServiceKey = false) {
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  const activeKey = (useServiceKey && supabaseServiceRoleKey)
    ? supabaseServiceRoleKey
    : supabaseAnonKey;
  
  // Lógica de Schema Mejorada:
  // 1. Intenta leer la variable de entorno. Es la opción ideal.
  const schemaFromEnv = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA;
  let schema;

  if (schemaFromEnv) {
    schema = schemaFromEnv;
  } else if (supabaseServiceRoleKey) {
    // 2. Si la variable no existe, PERO sí existe la Role Key (estamos en el VPS),
    //    asumimos que el schema debe ser 'rosales'. Esto actúa como un seguro.
    schema = 'rosales';
  } else {
    // 3. Si no se cumple nada de lo anterior (estamos en localhost sin la variable),
    //    usamos 'public' para mantener la compatibilidad.
    schema = 'public';
  }

  return createClient(supabaseUrl, activeKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    db: { schema: schema }
  });
}
