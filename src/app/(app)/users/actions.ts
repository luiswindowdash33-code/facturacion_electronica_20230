
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        const supabase = createSupabaseServerClient();
        // If the client fails to initialize (e.g., missing service key), it will throw.
        // We catch this to allow the page to render, especially for creating the first user.
        const { data, error } = await supabase.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error);
            // Return empty data to allow the page to render, e.g., if the table is empty.
            return { data: [] };
        }
        return { data };
    } catch (e: any) {
        console.error("Server-side Supabase error in getUsers:", e.message);
        // We return empty data so the user can access the page and create the first user.
        return { data: [] };
    }
}

export async function saveUser(userData: any, id?: number) {
    try {
        const supabase = createSupabaseServerClient();
        const { name, username, role, password } = userData;

        const dataToUpsert: any = { name, username, role };
        if (password) {
            // In a real application, the password should be hashed before saving.
            dataToUpsert.password = password;
        }

        let query;
        if (id) {
            query = supabase.from('users').update(dataToUpsert).eq('id', id);
        } else {
            // A password is required for new users.
            if (!password) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            query = supabase.from('users').insert([{ ...dataToUpsert, password: password }]).select();
        }
        
        const { error } = await query;
        if (error) {
            console.error("Error saving user:", error);
            return { error: error.message };
        }

        revalidatePath('/users');
        return { success: true };

    } catch(e: any) {
        console.error("Server-side Supabase error in saveUser:", e.message);
        return { error: `Error de servidor: ${e.message}. Verifique la configuración de la clave de servicio de Supabase.` };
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
