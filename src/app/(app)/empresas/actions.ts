
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

// Obtener todas las sucursales
export async function getBranches() {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase
      .from('empresas')
      .select('*')
      .order('id');
      
    if (error) throw error;
    return { data };
  } catch (error: any) {
    console.error('Error fetching branches:', error);
    return { error: `Error al obtener las sucursales: ${error.message}` };
  }
}

// Crear una nueva sucursal
export async function createBranch(branchData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('create_branch', {
            p_name: branchData.name,
            p_razon_social: branchData.razon_social,
            p_ruc: branchData.ruc,
            p_direccion: branchData.direccion,
            p_district: branchData.district,
            p_province: branchData.province,
            p_department: branchData.department,
            p_phone: branchData.phone,
            p_email: branchData.email
        });

        if (error) throw error;
        revalidatePath('/empresas');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating branch:', error);
        return { error: `Error al crear la sucursal: ${error.message}` };
    }
}


// Actualizar una sucursal
export async function updateBranch(id: number, branchData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('update_branch', {
            p_id: id,
            p_name: branchData.name,
            p_razon_social: branchData.razon_social,
            p_ruc: branchData.ruc,
            p_direccion: branchData.direccion,
            p_district: branchData.district,
            p_province: branchData.province,
            p_department: branchData.department,
            p_phone: branchData.phone,
            p_email: branchData.email
        });

        if (error) throw error;
        revalidatePath('/empresas');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating branch:', error);
        return { error: `Error al actualizar la sucursal: ${error.message}` };
    }
}


// Activar una sucursal (y desactivar las demás)
export async function setActiveBranch(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        // Paso 1: Desactivar cualquier otra sucursal que esté activa.
        const { error: deactivateError } = await supabase
            .from('empresas')
            .update({ is_active: false })
            .eq('is_active', true);

        if (deactivateError) {
            console.error('Error deactivating old branch:', deactivateError);
            throw new Error(`Error al desactivar la sucursal anterior: ${deactivateError.message}`);
        }

        // Paso 2: Activar la nueva sucursal seleccionada.
        const { error: activateError } = await supabase
            .from('empresas')
            .update({ is_active: true })
            .eq('id', id);

        if (activateError) {
            console.error('Error activating new branch:', activateError);
            throw new Error(`Error al activar la nueva sucursal: ${activateError.message}`);
        }

        revalidatePath('/empresas');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (error: any) {
        console.error('Error setting active branch:', error);
        return { error: `Error al activar la sucursal: ${error.message}` };
    }
}

// Desactivar una sucursal
export async function deactivateBranch(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('deactivate_branch', { p_branch_id: id });
        if (error) throw error;
        revalidatePath('/empresas');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (error: any) {
        console.error('Error deactivating branch:', error);
        return { error: `Error al desactivar la sucursal: ${error.message}` };
    }
}


// Obtiene el nombre de la sucursal activa para mostrar en el dashboard
export async function getActiveBranchInfo() {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase
      .from('empresas')
      .select('name')
      .eq('is_active', true)
      .limit(1)
      .single();

    if (error) {
      // Si no se encuentra ninguna activa (ej. PGRU116), busca la primera disponible
      if (error.code === 'PGRST116') { 
        const { data: firstBranch, error: firstBranchError } = await supabase
            .from('empresas')
            .select('name')
            .order('id')
            .limit(1)
            .single();

        if (firstBranchError) throw firstBranchError;
        return { data: { activeBranchName: firstBranch?.name || 'N/A' } };
      }
      throw error;
    }

    return { data: { activeBranchName: data.name } };
  } catch (error: any) {
    console.error('Error fetching active branch info:', error);
    return { error: `Error al obtener la sucursal activa: ${error.message}` };
  }
}
