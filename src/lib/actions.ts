
'use server';

import { supabaseClient } from "./supabaseClient";

export async function updateCorrelative(serie: string) {

  // Llamamos a una función de base de datos (RPC) para hacer el incremento de forma atómica.
  // Esto es más seguro contra condiciones de carrera que leer y luego escribir.
  const { error } = await supabaseClient.rpc('incrementar_correlativo', {
    p_serie: serie 
  });

  if (error) {
    console.error('Error al actualizar el correlativo:', error);
    // Podríamos retornar un error para manejarlo en el cliente si es necesario
    return { success: false, error: error.message };
  }

  return { success: true };
}
