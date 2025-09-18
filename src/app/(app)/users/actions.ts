
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function createUser(userData: any) {
  const supabase = createSupabaseServerClient();
  try {
    const { error } = await supabase.rpc('create_user_with_store', {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password,
        p_role: userData.role,
        p_tienda_id: userData.tienda_id
    });

    if (error) {
      console.error("Error creating user via RPC:", error);
      throw new Error(`Error en la base de datos: ${error.message}`);
    }

    revalidatePath('/users');
    return { success: true };

  } catch (error: any) {
    return { error: error.message };
  }
}

export async function updateUser(id: number, userData: any) {
  const supabase = createSupabaseServerClient();
  try {
    const hasPassword = userData.password && userData.password.trim() !== '';

    const { error } = await supabase.rpc('update_user', {
      p_user_id: id,
      p_name: userData.name,
      p_username: userData.username,
      p_role: userData.role,
      p_password: hasPassword ? userData.password : null,
      p_tienda_id: userData.tienda_id
    });

    if (error) {
      console.error("Error updating user via RPC:", error);
      throw new Error(`Error en la base de datos: ${error.message}`);
    }
    
    revalidatePath('/users');
    return { success: true };

  } catch (error: any) {
    return { error: error.message };
  }
}

export async function deleteUser(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('delete_user', {
            p_user_id: id
        });
        
        if (error) {
            console.error("Error deleting user via RPC:", error);
            throw new Error(`Error en la base de datos: ${error.message}`);
        }

        revalidatePath('/users');
        return { success: true };

    } catch (error: any) {
        return { error: error.message };
    }
}

export async function loginUser(username: string, password_plain: string) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .rpc('authenticate_user', {
                p_username: username,
                p_password_plain: password_plain
            })
            .single();

        if (error) {
            console.error('Login RPC error:', error);
            throw new Error(error.message);
        }
        
        if (!data) {
             return { data: null, error: 'Credenciales inválidas.' };
        }

        return { data, error: null };
    } catch (error: any) {
        console.error('Catch block error during login:', error);
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
