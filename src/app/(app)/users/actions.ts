
'use server';

import { supabaseClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function createUser(userData: any) {
  try {
    const { error } = await supabaseClient.rpc('create_first_user', {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password,
        p_role: userData.role
    });

    if (error) {
      console.error("Error calling RPC function:", error);
      throw new Error(`Error en la función RPC: ${error.message}. Asegúrate de que la función 'create_first_user' exista en Supabase y que el rol 'anon' tenga permisos para ejecutarla.`);
    }

    revalidatePath('/users');
    return { success: true };

  } catch (error: any) {
    return { error: error.message };
  }
}
