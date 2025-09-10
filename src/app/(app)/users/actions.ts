
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function createUser(userData: any) {
  // Use the server client for elevated privileges
  const supabase = createSupabaseServerClient();
  try {
    const { error } = await supabase.rpc('create_first_user', {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password,
        p_role: userData.role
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
    // Determine if password needs to be updated
    const hasPassword = userData.password && userData.password.trim() !== '';

    const { error } = await supabase.rpc('update_user', {
      p_user_id: id,
      p_name: userData.name,
      p_username: userData.username,
      p_role: userData.role,
      p_password: hasPassword ? userData.password : null // Pass null if no new password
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
