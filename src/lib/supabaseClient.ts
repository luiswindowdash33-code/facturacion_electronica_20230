
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseSchema = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || 'public';

if (!supabaseUrl || !supabaseAnonKey) {
    console.error("ADVERTENCIA: Las variables de entorno NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY no están configuradas.");
}

// CLIENTE PARA EL NAVEGADOR (El "Salón")
// Se usa en componentes con 'use client'. Usa la llave Anon.
export const supabaseClient = createClient(supabaseUrl!, supabaseAnonKey!, {
    db: { schema: supabaseSchema }
});

// FUNCIÓN PARA CREAR CLIENTE PARA EL SERVIDOR (La "Cocina")
// Se usa en Server Actions o API Routes.
export const createSupabaseServerClient = (useServiceKey = false) => {
    // VARIABLE PRIVADA (Solo la ve el Servidor por seguridad)
    const supabaseRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    // Si se pide la Role Key y existe, se usa. Si no, se usa la Anon Key.
    const activeKey = (useServiceKey && supabaseRoleKey) ? supabaseRoleKey : supabaseAnonKey!;
    
    return createClient(supabaseUrl!, activeKey, {
        db: { schema: supabaseSchema },
        auth: {
            // Requerido para clientes de servidor
            autoRefreshToken: false,
            persistSession: false
        }
    });
};
