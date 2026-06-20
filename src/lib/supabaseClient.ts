import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Evitar que el build falle por falta de variables en entornos de CI/CD como GitHub/Netlify
if (!supabaseUrl || !supabaseAnonKey) {
  console.warn("ADVERTENCIA: Faltan variables de Supabase (URL y ANON_KEY). El build continuará pero la conexión fallará en runtime si no se configuran.");
}

// Lógica de Schema:
// 1. Intenta leer la variable de entorno NEXT_PUBLIC_SUPABASE_SCHEMA.
// 2. Si no existe, y detectamos que estamos en el VPS (hay Role Key), usamos 'rosales'.
// 3. Por defecto, usa 'public'.
export const getEffectiveSchema = () => {
  const schemaFromEnv = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA;
  const isVps = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (schemaFromEnv) return schemaFromEnv;
  if (isVps) return 'rosales';
  return 'public';
};

const activeSchema = getEffectiveSchema();

// CLIENTE PARA EL NAVEGADOR (Con bloqueo de Schema para Tablas)
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: activeSchema }
});

// CLIENTE PARA EL SERVIDOR (Para Server Actions)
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

// CLIENTE EXCLUSIVO PARA STORAGE (Sin bloqueo de Schema)
// Esto permite que el Storage funcione siempre, sin importar en qué schema estemos.
export function createSupabaseStorageServerClient() {
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const activeKey = supabaseServiceRoleKey || supabaseAnonKey;

  return createClient(supabaseUrl, activeKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
    // NOTA: No incluimos 'db: { schema }' para que pueda ver el sistema de Storage global.
  });
}
