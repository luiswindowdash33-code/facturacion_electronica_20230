import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("ERROR: Faltan variables de Supabase (URL y ANON_KEY). Revisa tu archivo .env");
}

// Lógica de Schema Mejorada:
// 1. Intenta leer la variable de entorno NEXT_PUBLIC_SUPABASE_SCHEMA.
// 2. Si no existe, y detectamos que estamos en el VPS (hay Role Key), usamos 'rosales'.
// 3. Por defecto, usa 'public'.
const getEffectiveSchema = () => {
  const schemaFromEnv = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA;
  const isVps = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (schemaFromEnv) return schemaFromEnv;
  if (isVps) return 'rosales';
  return 'public';
};

const activeSchema = getEffectiveSchema();

// CLIENTE PARA EL NAVEGADOR (El "Salón")
// Seguro para usar en componentes 'use client'. Usa la llave pública (Anon).
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: activeSchema }
});

// FUNCIÓN PARA CREAR CLIENTE EN EL SERVIDOR (La "Cocina")
// Se usa en Server Actions. Puede usar la llave de servicio (Role Key) para tener más permisos.
export function createSupabaseServerClient(useServiceKey = false) {
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  const activeKey = (useServiceKey && supabaseServiceRoleKey)
    ? supabaseServiceRoleKey
    : supabaseAnonKey;

  return createClient(supabaseUrl, activeKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    db: { schema: activeSchema }
  });
}