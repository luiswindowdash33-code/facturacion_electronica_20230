
'use server';

import { createSupabaseServerClient, supabaseClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        const supabase = createSupabaseServerClient();
        const { data, error } = await supabase.from('users').select('*').order('id');
        if (error) {
            throw error;
        }
        return { data };
    } catch (e: any) {
        if (e.message.includes("service role key") || e.code === 'PGRST001') {
            console.warn("Supabase service key not set or read access denied, falling back to public client for getUsers. RLS policies must allow read access.");
             try {
                const { data: publicData, error: publicError } = await supabaseClient.from('users').select('*').order('id');
                if(publicError) throw publicError;
                return { data: publicData };
             } catch (publicE: any) {
                console.error("Error fetching users with public client:", publicE.message);
                return { data: [], error: `Error de cliente público: ${publicE.message}` };
             }
        }
        console.error("Server-side Supabase error in getUsers:", e.message);
        return { data: [], error: e.message };
    }
}

export async function saveUser(userData: any, id?: number) {
    try {
        const { name, username, role, password } = userData;
        const dataToUpsert: any = { name, username, role };
        
        if (password && password.length > 0) {
            dataToUpsert.password = password;
        }

        let query;
        if (id) {
            query = supabaseClient.from('users').update(dataToUpsert).eq('id', id);
        } else {
            if (!password) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            query = supabaseClient.from('users').insert([ dataToUpsert ]).select();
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
