
'use server';

import { createSupabaseServerClient, supabaseClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        // Para obtener usuarios, sí es seguro usar el cliente de servidor si está disponible,
        // o el cliente público si no lo está, ya que la lectura debería estar permitida.
        const supabase = createSupabaseServerClient();
        const { data, error } = await supabase.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error);
            // Si falla por RLS o clave, devolver array vacío para no bloquear la UI.
            return { data: [] };
        }
        return { data };
    } catch (e: any) {
        // Captura el error si la service key no está definida.
        if (e.message.includes("service role key")) {
            console.warn("Supabase service key not set, falling back to public client for getUsers. RLS policies must allow read access.");
             try {
                // Intento de fallback con el cliente público.
                const { data, error: publicError } = await supabaseClient.from('users').select('*').order('id');
                if(publicError) throw publicError;
                return { data };
             } catch (publicE: any) {
                console.error("Error fetching users with public client:", publicE.message);
                return { data: [] };
             }
        }
        console.error("Server-side Supabase error in getUsers:", e.message);
        return { data: [] };
    }
}

export async function saveUser(userData: any, id?: number) {
    try {
        // Usar SIEMPRE el cliente público para inserciones/actualizaciones desde la UI.
        // La autorización debe ser manejada por las políticas de RLS de Supabase.
        const supabase = supabaseClient;
        const { name, username, role, password } = userData;

        const dataToUpsert: any = { name, username, role };
        
        // Solo incluir la contraseña si se está proporcionando una.
        if (password && password.length > 0) {
            dataToUpsert.password = password;
        }

        let query;
        if (id) {
            // Actualizar un usuario existente
            query = supabase.from('users').update(dataToUpsert).eq('id', id);
        } else {
            // Crear un nuevo usuario. La contraseña es obligatoria.
            if (!password) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            query = supabase.from('users').insert([ dataToUpsert ]).select();
        }
        
        const { error } = await query;

        if (error) {
            console.error("Error saving user:", error);
            return { error: `Error de base de datos: ${error.message}. Verifique los permisos (RLS).` };
        }

        revalidatePath('/users');
        return { success: true };

    } catch(e: any) {
        console.error("Server-side error in saveUser:", e.message);
        return { error: `Error de servidor: ${e.message}.` };
    }
}

export async function deleteUser(id: number) {
    try {
        // La eliminación es una operación destructiva, por lo que es más seguro
        // requerir la clave de servicio del servidor aquí.
        const supabase = createSupabaseServerClient();
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (error) {
            console.error("Error deleting user:", error);
            return { error: error.message };
        }

        revalidatePath('/users');
        return { success: true };
    } catch (e: any) {
        console.error("Server-side Supabase error in deleteUser:", e.message);
        return { error: `Error de servidor: ${e.message}. Verifique la configuración de la clave de servicio de Supabase.` };
    }
}
