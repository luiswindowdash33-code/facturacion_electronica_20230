
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getCompanies() {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase.from('empresas').select('*').order('id');
    if (error) throw error;
    return { data };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function getCompanyById(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.from('empresas').select('*').eq('id', id).single();
        if (error) throw error;
        return { data };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function updateCompany(id: number, companyData: any) {
  const supabase = createSupabaseServerClient();
  try {
    const { error } = await supabase.from('empresas').update(companyData).eq('id', id);
    if (error) throw error;
    revalidatePath('/company');
    revalidatePath(`/company/${id}`);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function setActiveCompany(id: number) {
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

        revalidatePath('/company');
        revalidatePath(`/company/${id}`);
        revalidatePath('/dashboard');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

export async function getActiveUserAndCompany() {
    const supabase = createSupabaseServerClient();
    try {
        const { data: company, error: companyError } = await supabase
            .from('empresas')
            .select('razon_social')
            .eq('is_active', true)
            .single();
        
        if (companyError && companyError.code !== 'PGRST116') { // Ignore "No rows found"
            throw companyError;
        }

        return { 
            data: {
                activeCompany: company || { razon_social: 'Mi Negocio S.A.C.' }
            }
        };

    } catch (error: any) {
        return { error: error.message };
    }
}
