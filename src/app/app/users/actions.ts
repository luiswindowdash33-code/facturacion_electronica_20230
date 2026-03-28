'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getUsersAndBranches() {
    const supabase = createSupabaseServerClient(true);

    try {
        const usersPromise = supabase.from('users').select('*').order('id');
        const branchesPromise = supabase.from('empresas').select('*');

        const [usersResult, branchesResult] = await Promise.all([usersPromise, branchesPromise]);

        if (usersResult.error) {
            throw new Error(`Al obtener usuarios: ${usersResult.error.message}`);
        }
        if (branchesResult.error) {
            throw new Error(`Al obtener sucursales: ${branchesResult.error.message}`);
        }

        return { 
            data: { users: usersResult.data, branches: branchesResult.data }, 
            error: null 
        };

    } catch (error: any) {
        console.error("Error en getUsersAndBranches:", error);
        return { data: null, error: error.message };
    }
}

export async function checkIfUsersExist() {
  const supabase = createSupabaseServerClient();
  try {
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true });

    if (error) {
      if (error.message.includes('fetch failed')) {
          return { data: null, error: 'Error de conexión: No se pudo contactar con Supabase. Revisa tu archivo .env y tu internet.' };
      }
      return { data: null, error: `No se pudo verificar la tabla de usuarios: ${error.message}` };
    }
    
    return { data: (count || 0) > 0, error: null };

  } catch (error: any) {
    return { data: null, error: 'Error inesperado al conectar con la base de datos.' };
  }
}

export async function createUser(userData: any) {
  const supabase = createSupabaseServerClient(true);
  try {
    const rpcPayload: any = {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password,
        p_tienda_id: userData.tienda_id,
        p_role: userData.role 
    };

    const { error } = await supabase.rpc('create_user_with_store', rpcPayload);

    if (error) {
      console.error("Error creating user via RPC:", error);
      throw new Error(`Error en la base de datos: ${error.message}`);
    }

    revalidatePath('/app/users');
    return { success: true };

  } catch (error: any) {
    return { error: error.message };
  }
}

export async function updateUser(id: number, userData: any) {
  const supabase = createSupabaseServerClient(true);
  try {
    const passwordToUpdate = (userData.password && userData.password.trim() !== '') ? userData.password : null;

    const rpcPayload: any = {
      p_user_id: id,
      p_name: userData.name,
      p_username: userData.username,
      p_password: passwordToUpdate,
      p_tienda_id: userData.tienda_id,
      p_role: userData.role
    };

    const { error } = await supabase.rpc('update_user', rpcPayload);

    if (error) {
      console.error("Error updating user via RPC:", error);
      throw new Error(`Error en la base de datos: ${error.message}`);
    }
    
    revalidatePath('/app/users');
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
        const { data: users, error: findError } = await supabase
            .from('users')
            .select('*')
            .eq('username', username);

        if (findError) {
            if (findError.message.includes('fetch failed')) {
                throw new Error('Error de red: No se pudo conectar con la base de datos.');
            }
            throw findError;
        }

        if (!users || users.length === 0) {
            return { data: null, error: 'Credenciales inválidas.' };
        }
        
        const user = users.find(u => u.password === password_plain);
        
        if (!user) {
            return { data: null, error: 'Credenciales inválidas.' };
        }
        
        let branchData = null;
        if (user.tienda_id) {
            const { data: branch, error: branchError } = await supabase
                .from('empresas')
                .select('id, name, serie_prefijo')
                .eq('id', user.tienda_id)
                .single();
            if (!branchError) {
                branchData = branch;
            }
        }
        
        const { password, ...userWithoutPassword } = user;

        return { 
            data: {
                ...userWithoutPassword,
                empresas: branchData
            }, 
            error: null 
        };

    } catch (error: any) {
        return { data: null, error: error.message || 'Error del servidor al intentar iniciar sesión.' };
    }
}
