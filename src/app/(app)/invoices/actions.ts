'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

// This file is being kept for future server actions, but the saveInvoice logic
// has been moved back to the client-side form to resolve network issues.

export async function updateCorrelative(tipo_documento: string, serie_prefijo: string, sucursal_id: string) {
    try {
        const supabase = createSupabaseServerClient();
        const { error: rpcError } = await supabase.rpc('actualizar_correlativo', {
            p_tipo_documento: tipo_documento,
            p_serie_prefijo: serie_prefijo,
            p_sucursal_id: sucursal_id,
        });

        if (rpcError) {
            throw new Error(`Error al actualizar correlativo: ${rpcError.message}`);
        }
        return { success: true };
    } catch (error: any) {
        console.error("Error al actualizar correlativo en Supabase:", error);
        throw new Error(`Error al actualizar correlativo: ${error.message}`);
    }
}
