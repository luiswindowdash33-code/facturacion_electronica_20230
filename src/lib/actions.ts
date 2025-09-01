
'use server';

import { supabaseClient } from "./supabaseClient";

// This function is now designed to be called from the client-side forms.
// It directly uses the supabaseClient (anon key) to call the RPC function.
// This is secure because the 'incrementar_correlativo' function in Supabase
// is designed to only increment the value, and the table's RLS policies
// will prevent unauthorized writes. The actual logic is safely on the server.
export async function updateCorrelative(serie: string) {
  const { error } = await supabaseClient.rpc('incrementar_correlativo', {
    p_serie: serie 
  });

  if (error) {
    console.error('Error al actualizar el correlativo via RPC:', error);
    return { success: false, error: error.message };
  }

  return { success: true };
}
