
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

// Esta variable determina el modo de operación.
// Si NO hay SUPABASE_SERVICE_ROLE_KEY, estamos en modo "VPS" (sin roles en la DB).
const isVpsMode = !process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function getUsersAndBranches() {
    const supabase = createSupabaseServerClient(true); // Intenta usar la clave de servicio

    const usersPromise = supabase.from('users').select('*').order('id');
    const branchesPromise = supabase.from('empresas').select('*');

    const [usersResult, branchesResult] = await Promise.all([usersPromise, branchesPromise]);

    if (usersResult.error) {
        return { data: null, error: `Al obtener usuarios: ${usersResult.error.message}` };
    }
    if (branchesResult.error) {
        return { data: null, error: `Al obtener sucursales: ${branchesResult.error.message}` };
    }

    // Si estamos en modo VPS, asignamos el rol de Administrador a todos los usuarios para la UI.
    const finalUsers = usersResult.data.map(user => {
        if (isVpsMode) {
            return { ...user, role: 'Administrador' };
        }
        return user;
    });

    return { 
        data: { users: finalUsers, branches: branchesResult.data }, 
        error: null 
    };
}


export async function checkIfUsersExist() {
  const supabase = createSupabaseServerClient();
  try {
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true });

    if (error) {
      console.error('Error counting users:', error);
      // Devuelve un error explícito en lugar de un valor por defecto.
      return { data: null, error: `No se pudo verificar la tabla de usuarios: ${error.message}` };
    }
    
    return { data: (count || 0) > 0, error: null };

  } catch (error: any) {
    console.error('Catch block error in checkIfUsersExist:', error);
    return { data: null, error: error.message };
  }
}

export async function createUser(userData: any) {
  const supabase = createSupabaseServerClient(true);
  try {
    const rpcPayload: any = {
        p_name: userData.name,
        p_username: userData.username,
        p_password: userData.password,
        p_tienda_id: userData.tienda_id
    };
    
    // Solo añadimos el rol al payload si NO estamos en modo VPS
    if (!isVpsMode) {
        rpcPayload.p_role = userData.role;
    }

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
      p_tienda_id: userData.tienda_id
    };

    // Solo añadimos el rol al payload si NO estamos en modo VPS
    if (!isVpsMode) {
      rpcPayload.p_role = userData.role;
    }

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
        const { data: user, error: findError } = await supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .single();

        if (findError || !user) {
            console.error('Login user not found error:', findError);
            return { data: null, error: 'Credenciales inválidas.' };
        }
        
        if (password_plain !== user.password) {
            return { data: null, error: 'Credenciales inválidas.' };
        }
        
        // Lógica para adaptar el rol del usuario
        let finalUserObject = { ...user };
        if (isVpsMode) {
            // Si estamos en modo VPS, forzamos el rol a Administrador.
            (finalUserObject as any).role = 'Administrador';
        }

        let branchData = null;
        if (finalUserObject.tienda_id) {
            const { data: branch, error: branchError } = await supabase
                .from('empresas')
                .select('id, name, serie_prefijo')
                .eq('id', finalUserObject.tienda_id)
                .single();
            if (branchError) {
                console.error('Error fetching branch for user:', branchError);
            } else {
                branchData = branch;
            }
        }
        
        const { password, ...userWithoutPassword } = finalUserObject;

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
