import { createClient } from '@supabase/supabase-js';

// Usamos valores temporales válidos (formato URL) si faltan las variables para que el build de Next.js no falle
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-project.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  console.warn("ADVERTENCIA: Faltan variables de Supabase (URL y ANON_KEY). El build continuará pero la conexión fallará en runtime si no se configuran.");
}

export const getEffectiveSchema = () => {
  const schemaFromEnv = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA;
  const isVps = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (schemaFromEnv) return schemaFromEnv;
  if (isVps) return 'rosales';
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
