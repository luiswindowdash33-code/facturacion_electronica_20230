
'use server';

import { supabaseClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    try {
        const { data, error } = await supabaseClient.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error.message);
            // Return empty array to prevent page crash if table is not accessible
            return { data: [], error: error.message };
        }
        return { data: data || [] };
    } catch (e: any) {
        console.error("Error in getUsers:", e.message);
        return { data: [], error: e.message };
    }
}

export async function saveUser(userData: any, id?: number) {
    try {
        const { name, username, role, password } = userData;
        
        if (id) {
            // UPDATE existing user
            const dataToUpdate: any = { name, username, role };
            if (password && password.trim().length > 0) {
                dataToUpdate.password = password;
            }

            const { error } = await supabaseClient
                .from('users')
                .update(dataToUpdate)
                .eq('id', id);

            if (error) {
                console.error("Error updating user:", error);
                if (error.message.includes('violates row-level security policy')) {
                     return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
                }
                return { error: `Error de base de datos: ${error.message}.` };
            }
        } else {
            // CREATE new user
            if (!password || password.trim().length === 0) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            
            const dataToInsert = { name, username, role, password };

            const { error } = await supabaseClient
                .from('users')
                .insert([dataToInsert]);
            
            if (error) {
                console.error("Error inserting user:", error);
                if (error.message.includes('violates row-level security policy')) {
                     return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
                }
                return { error: `Error de base de datos: ${error.message}.` };
            }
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
             if (error.message.includes('violates row-level security policy')) {
                 return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
            }
            return { error: `Error de base de datos: ${error.message}.` };
        }

        revalidatePath('/users');
        return { success: true };
    } catch (e: any) {
        console.error("Error in deleteUser:", e.message);
        return { error: `Error de servidor: ${e.message}.` };
    }
}
