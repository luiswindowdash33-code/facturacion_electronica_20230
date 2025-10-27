
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

// Obtener todas las tiendas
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
    return { error: `Error al obtener las tiendas: ${error.message}` };
  }
}

// Crear una nueva tienda
export async function createBranch(branchData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('create_branch', {
            p_name: branchData.name,
            p_direccion: branchData.direccion,
            p_district: branchData.district,
            p_province: branchData.province,
            p_department: branchData.department,
            p_phone: branchData.phone,
            p_email: branchData.email,
            p_serie_prefijo: branchData.serie_prefijo,
            // RUC y Razon Social ya no se manejan aquí
            p_razon_social: null, 
            p_ruc: null
        });

        if (error) throw error;
        revalidatePath('/empresas');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating branch:', error);
        return { error: `Error al crear la tienda: ${error.message}` };
    }
}


// Actualizar una tienda
export async function updateBranch(id: number, branchData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('update_branch', {
            p_id: id,
            p_name: branchData.name,
            p_direccion: branchData.direccion,
            p_district: branchData.district,
            p_province: branchData.province,
            p_department: branchData.department,
            p_phone: branchData.phone,
            p_email: branchData.email,
            p_serie_prefijo: branchData.serie_prefijo,
            // RUC y Razon Social ya no se manejan aquí
            p_razon_social: null,
            p_ruc: null
        });

        if (error) throw error;
        revalidatePath('/empresas');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating branch:', error);
        return { error: `Error al actualizar la tienda: ${error.message}` };
    }
}
