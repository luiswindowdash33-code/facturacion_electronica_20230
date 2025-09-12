
'use server';

import { supabaseClient } from '@/lib/supabaseClient';

export async function getActiveBranchInfo() {
  try {
    const { data, error } = await supabaseClient
      .from('empresas')
      .select('name')
      .eq('is_active', true)
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') { // No active branch found
        const { data: firstBranch, error: firstBranchError } = await supabaseClient
            .from('empresas')
            .select('name')
            .limit(1)
            .single();

        if (firstBranchError) throw firstBranchError;
        return { data: { activeBranchName: firstBranch.name } };
      }
      throw error;
    }

    return { data: { activeBranchName: data.name } };
  } catch (error: any) {
    console.error('Error fetching active branch info:', error);
    return { error: `Error al obtener la sucursal activa: ${error.message}` };
  }
}
