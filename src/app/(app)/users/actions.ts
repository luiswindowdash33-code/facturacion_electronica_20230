
'use server';

import { supabaseClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        const { data, error } = await supabaseClient.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error.message);
            return { data: [], error: error.message };
        }
        return { data };
    } catch (e: any) {
        console.error("Error in getUsers:", e.message);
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
            // Updating an existing user
            query = supabaseClient.from('users').update(dataToUpsert).eq('id', id);
        } else {
            // Creating a new user
            if (!password) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            query = supabaseClient.from('users').insert([dataToUpsert]).select();
        }
        
        const { error } = await query;

        if (error) {
            console.error("Error saving user to Supabase:", error);
            if (error.message.includes('violates row-level security policy')) {
                 return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
            }
            return { error: `Error de base de datos: ${error.message}.` };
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
        const { error } = await supabaseClient.from('users').delete().eq('id', id);
        if (error) {
            console.error("Error deleting user:", error);
            return { error: error.message };
        }

        revalidatePath('/users');
        return { success: true };
    } catch (e: any) {
        console.error("Error in deleteUser:", e.message);
        return { error: `Error de servidor: ${e.message}.` };
    }
}
