import { createClient } from '@supabase/supabase-js';

// Usamos valores temporales válidos si faltan las variables para evitar errores fatales en el build de GitHub.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-project.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  console.warn("ADVERTENCIA: Faltan variables de Supabase (URL y ANON_KEY). El build continuará con valores temporales.");
}

export const getEffectiveSchema = () => {
  const schemaFromEnv = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA;
  // Eliminamos la lógica que forzaba el esquema 'rosales' en el servidor.
  // Ahora usará el esquema de la variable de entorno o 'public' por defecto.
  if (schemaFromEnv) return schemaFromEnv;
  return 'public';
};

const activeSchema = getEffectiveSchema();

export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: activeSchema }
});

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

export function createSupabaseStorageServerClient() {
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const activeKey = supabaseServiceRoleKey || supabaseAnonKey;

  return createClient(supabaseUrl, activeKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}
