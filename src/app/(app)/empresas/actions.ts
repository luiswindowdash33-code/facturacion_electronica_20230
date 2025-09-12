'use server';

import { supabaseClient, createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';

// This function can be called from client components
export async function getActiveBranchInfo() {
  try {
    const { data, error } = await supabaseClient
      .from('empresas')
      .select('name')
      .eq('is_active', true)
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        const { data: firstBranch, error: firstBranchError } = await supabaseClient
            .from('empresas')
            .select('name')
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


// --- Server-only actions below ---

export async function getBranches() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.from('empresas').select('*').order('id');
        if (error) throw new Error(`Error al obtener sucursales: ${error.message}`);
        return { data };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function updateBranch(id: number, branchData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const updateData = { ...branchData };
        // Ensure id is not in the update payload
        delete updateData.id;
        delete updateData.is_active;

        const { error } = await supabase.from('empresas').update(updateData).eq('id', id);
        
        if (error) {
            console.error("Error updating branch:", error);
            throw new Error(`Error en la base de datos: ${error.message}`);
        }
        
        revalidatePath('/(app)/empresas', 'page');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function setActiveBranch(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        // This should ideally be a single transaction or an RPC call
        const { error: errorDeactivate } = await supabase.from('empresas').update({ is_active: false }).neq('id', id);
        if (errorDeactivate) throw new Error(`Error al desactivar otras sucursales: ${errorDeactivate.message}`);
        
        const { error: errorActivate } = await supabase.from('empresas').update({ is_active: true }).eq('id', id);
        if (errorActivate) throw new Error(`Error al activar la sucursal: ${errorActivate.message}`);

        revalidatePath('/(app)/empresas', 'page');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}
