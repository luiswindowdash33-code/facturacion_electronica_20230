
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getBranches() {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase.from('empresas').select('*').order('id');
    if (error) throw error;
    return { data };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function getBranchById(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.from('empresas').select('*').eq('id', id).single();
        if (error) throw error;
        // Map 'direccion' to 'address' to match component expectation
        if (data && data.direccion) {
            data.address = data.direccion;
            delete data.direccion;
        }
        return { data };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function updateBranch(id: number, branchData: any) {
  const supabase = createSupabaseServerClient();
  try {
    // We remove the id from the data to be updated, as it's not a column in the table
    const { id: branchId, ...rest } = branchData;

    // Map 'address' back to 'direccion' for Supabase
    const updateData: { [key: string]: any } = {};
    for (const key in rest) {
        if (key === 'address') {
            updateData['direccion'] = rest[key];
        } else {
            updateData[key] = rest[key];
        }
    }

    const { error } = await supabase.from('empresas').update(updateData).eq('id', id);
    if (error) throw error;
    revalidatePath('/branches');
    revalidatePath(`/branches/${id}`);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function setActiveBranch(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        // First, set all to inactive
        const { error: errorInactive } = await supabase
            .from('empresas')
            .update({ is_active: false })
            .eq('is_active', true);
        if (errorInactive) throw errorInactive;
        
        // Then, set the selected one to active
        const { error: errorActive } = await supabase
            .from('empresas')
            .update({ is_active: true })
            .eq('id', id);
        if (errorActive) throw errorActive;

        revalidatePath('/branches');
        revalidatePath(`/branches/${id}`);
        revalidatePath('/dashboard');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function getActiveBranchInfo() {
    const supabase = createSupabaseServerClient();
    try {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('razon_social')
            .eq('is_active', true)
            .single();
        
        if (branchError && branchError.code !== 'PGRST116') { // Ignore "No rows found"
            throw branchError;
        }

        return { 
            data: {
                activeBranchName: branch?.razon_social || 'Mi Negocio S.A.C.'
            }
        };

    } catch (error: any) {
        console.error('Error fetching active branch:', error);
        return { error: error.message };
    }
}
