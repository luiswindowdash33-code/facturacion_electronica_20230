
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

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
    const hashedPassword = await bcrypt.hash(userData.password, SALT_ROUNDS);

    const { error } = await supabase.rpc('create_user_with_store', {
        p_name: userData.name,
        p_username: userData.username,
        p_password: hashedPassword,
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
    let hashedPassword = null;
    if (userData.password && userData.password.trim() !== '') {
        hashedPassword = await bcrypt.hash(userData.password, SALT_ROUNDS);
    }

    const { error } = await supabase.rpc('update_user', {
      p_user_id: id,
      p_name: userData.name,
      p_username: userData.username,
      p_role: userData.role,
      p_password: hashedPassword,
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
    const supabase = createSupabaseServerClient(true); // Usar clave de servicio para poder actualizar la contraseña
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
        
        // La contraseña en la BD puede ser un hash o texto plano.
        const isHashed = user.password.startsWith('$2');
        let passwordMatch = false;

        if (isHashed) {
            // Si es un hash, lo comparamos con bcrypt.
            passwordMatch = await bcrypt.compare(password_plain, user.password);
        } else {
            // Si no, lo comparamos como texto plano (caso antiguo/inseguro).
            passwordMatch = (password_plain === user.password);
        }

        if (!passwordMatch) {
            return { data: null, error: 'Credenciales inválidas.' };
        }

        // Si el login fue exitoso Y la contraseña era de texto plano, la actualizamos a un hash.
        if (!isHashed) {
            const hashedPassword = await bcrypt.hash(password_plain, SALT_ROUNDS);
            const { error: updateError } = await supabase
                .from('users')
                .update({ password: hashedPassword })
                .eq('id', user.id);
            
            if (updateError) {
                // Si falla la actualización, no bloqueamos el login, pero sí lo informamos en consola.
                console.error('Error al migrar la contraseña a hash:', updateError);
            }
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
