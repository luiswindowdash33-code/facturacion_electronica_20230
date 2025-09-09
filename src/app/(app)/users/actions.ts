
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

export async function getUsers() {
    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase.from('users').select('*').order('id');
    if (error) {
        console.error("Error fetching users:", error);
        return { error: error.message };
    }
    return { data };
}

export async function saveUser(userData: any, id?: number) {
    const supabase = createSupabaseServerClient();
    const { name, username, role, password } = userData;

    const dataToUpsert: any = { name, username, role };
    if (password) {
        // En un caso real, la contraseña debería ser hasheada antes de guardarse.
        dataToUpsert.password = password;
    }

    let query;
    if (id) {
        query = supabase.from('users').update(dataToUpsert).eq('id', id);
    } else {
        query = supabase.from('users').insert([{ ...dataToUpsert, password: password || 'default' }]);
    }
    
    const { error } = await query;
    if (error) {
        console.error("Error saving user:", error);
        return { error: error.message };
    }

    revalidatePath('/users');
    return { success: true };
}

export async function deleteUser(id: number) {
    const supabase = createSupabaseServerClient();
    const { error } = await supabase.from('users').delete().eq('id', id);
    if (error) {
        console.error("Error deleting user:", error);
        return { error: error.message };
    }

    revalidatePath('/users');
    return { success: true };
}
