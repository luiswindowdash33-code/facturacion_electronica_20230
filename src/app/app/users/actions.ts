
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getUsers() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('users')
            .select('*, empresas (id, name)')
            .order('id');
        
        if (error) throw error;
        return { data };
    } catch (error: any) {
        console.error("Error fetching users:", error);
        return { error: `Error al obtener usuarios: ${error.message}` };
    }
}

export async function checkIfUsersExist() {
  const supabase = createSupabaseServerClient();
  try {
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true });

    if (error) {
      console.error('Error counting users:', error);
      // En caso de duda, asumimos que los usuarios existen para no bloquear la app.
      return { data: true };
    }
    
    return { data: (count || 0) > 0 };

  } catch (error: any) {
    console.error('Catch block error in checkIfUsersExist:', error);
    return { data: true }; // Medida de seguridad
  }
}

export async function createUser(userData: any) {
  const supabase = createSupabaseServerClient(true);
  try {
    const { error } = await supabase.rpc('create_user_with_store', {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password, // Contraseña en texto plano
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
  const supabase = createSupabaseServerClient(true);
  try {
    // Si se proporciona una nueva contraseña, la usamos. Si no, no la actualizamos.
    const passwordToUpdate = (userData.password && userData.password.trim() !== '') ? userData.password : null;

    const { error } = await supabase.rpc('update_user', {
      p_user_id: id,
      p_name: userData.name,
      p_username: userData.username,
      p_role: userData.role,
      p_password: passwordToUpdate, // Contraseña en texto plano o null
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
    const supabase = createSupabaseServerClient(true);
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
        const { data: user, error: findError } = await supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .single();

        if (findError || !user) {
            console.error('Login user not found error:', findError);
            return { data: null, error: 'Credenciales inválidas.' };
        }
        
        // Comparación directa de contraseñas en texto plano
        if (password_plain !== user.password) {
            return { data: null, error: 'Credenciales inválidas.' };
        }

        let branchData = null;
        if (user.tienda_id) {
            const { data: branch, error: branchError } = await supabase
                .from('empresas')
                .select('id, name, serie_prefijo')
                .eq('id', user.tienda_id)
                .single();
            if (branchError) {
                console.error('Error fetching branch for user:', branchError);
            } else {
                branchData = branch;
            }
        }
        
        const { password, ...userWithoutPassword } = user;

        const resultData = {
            ...userWithoutPassword,
            empresas: branchData
        };

        return { data: resultData, error: null };

    } catch (error: any) {
        console.error('Catch block error during login:', error);
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
