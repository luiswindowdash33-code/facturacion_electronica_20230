
'use server';

import { supabaseClient, createSupabaseServerClient } from '@/lib/supabaseClient';

// This function is designed to be called from a Server Action.
export async function saveInvoice(invoiceData: any) {
    // 1. Send data to n8n webhook
    try {
        // Using a public test webhook URL to ensure connectivity from the server environment.
        const API_URL = 'https://webhook.site/dd77704d-bcb1-4e23-84d1-11fd702b8392';
        
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(invoiceData),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`Error en la API de n8n: ${response.status} ${response.statusText} - ${errorBody}`);
        }
    } catch (error: any) {
        console.error("Error al enviar a n8n:", error);
        // We can decide if we want to stop the process here or just log the error
        // For now, we'll throw to make the issue visible
        throw new Error(`Error al contactar el webhook de n8n: ${error.message}`);
    }

    // 2. Update the correlative in Supabase
    try {
        const supabase = createSupabaseServerClient();
        const activeBranchId = 'principal'; // Assuming a default or logic to get this
        
        const { error: rpcError } = await supabase.rpc('actualizar_correlativo', {
            p_tipo_documento: invoiceData.tipoDoc,
            p_serie_prefijo: invoiceData.serie.startsWith('F') ? 'F' : 'B',
            p_sucursal_id: activeBranchId,
        });

        if (rpcError) {
            throw new Error(`Error al actualizar correlativo: ${rpcError.message}`);
        }
    } catch (error: any) {
         console.error("Error en RPC de Supabase:", error);
         throw new Error(`Error en la base de datos: ${error.message}`);
    }

    // If everything is successful, return a success message
    return { success: true, message: 'Comprobante procesado exitosamente.' };
}

    