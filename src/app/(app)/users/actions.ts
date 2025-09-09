
'use server';

import { createSupabaseServerClient, supabaseClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        const supabase = createSupabaseServerClient();
        const { data, error } = await supabase.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error);
            return { data: [] };
        }
        return { data };
    } catch (e: any) {
        console.error("Server-side Supabase error in getUsers:", e.message);
        return { data: [] };
    }
}

export async function saveUser(userData: any, id?: number) {
    try {
        // Usamos el cliente público para permitir la creación del primer usuario
        // sin la clave de servicio. Esto requiere que la tabla 'users'
        // tenga las políticas RLS adecuadas para permitir inserciones.
        const supabase = supabaseClient;
        const { name, username, role, password } = userData;

        const dataToUpsert: any = { name, username, role };
        if (password) {
            dataToUpsert.password = password;
        }

        let query;
        if (id) {
            // La actualización puede requerir la clave de servicio.
            const serverSupabase = createSupabaseServerClient();
            query = serverSupabase.from('users').update(dataToUpsert).eq('id', id);
        } else {
            if (!password) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            query = supabase.from('users').insert([{ ...dataToUpsert, password: password }]).select();
        }
        
        const { error } = await query;
        if (error) {
            console.error("Error saving user:", error);
            // Proporcionar un mensaje de error más específico
            if (error.message.includes("service role key")) {
                 return { error: `Error de servidor: Supabase service role key is not defined. This is required for server-side operations.. Verifique la configuración de la clave de servicio de Supabase.` };
            }
            return { error: error.message };
        }

        revalidatePath('/users');
        return { success: true };

    } catch(e: any) {
        console.error("Server-side Supabase error in saveUser:", e.message);
        return { error: `Error de servidor: ${e.message}.` };
    }
}

export async function deleteUser(id: number) {
    try {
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
