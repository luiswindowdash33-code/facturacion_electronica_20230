
'use server';

import { supabaseClient } from '@/lib/supabaseClient';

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
