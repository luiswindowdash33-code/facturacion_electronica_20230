'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

export async function saveInvoice(invoiceData: any) {
  const activeBranchId = invoiceData.company.sucursal_id || 'principal';
  
  // 1. Send data to n8n webhook
  try {
    const API_URL = process.env.N8N_WEBHOOK_URL || 'http://n8n:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';
    
    const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(invoiceData),
    });

    if (!response.ok) {
        const errorBody = await response.text();
        console.error("Error body from n8n:", errorBody);
        throw new Error(`Error en la API de n8n: ${response.status} ${response.statusText} - ${errorBody}`);
    }

  } catch (error: any) {
    console.error("Error al contactar el webhook de n8n:", error);
    // Let's re-throw a more specific error to the client.
    throw new Error(`Error al contactar el webhook de n8n: ${error.message}`);
  }

  // 2. Update the correlative in Supabase
  try {
    const supabase = createSupabaseServerClient();
    const { error: rpcError } = await supabase.rpc('actualizar_correlativo', {
        p_tipo_documento: invoiceData.tipoDoc,
        p_serie_prefijo: invoiceData.serie.startsWith('F') ? 'F' : 'B',
        p_sucursal_id: activeBranchId,
    });

    if (rpcError) {
        throw new Error(`Error al actualizar correlativo: ${rpcError.message}`);
    }
  } catch (error: any) {
    console.error("Error al actualizar correlativo en Supabase:", error);
    throw new Error(`Error al actualizar correlativo: ${error.message}`);
  }
  
  // If we reach here, everything was successful.
  return { success: true, documentNumber: `${invoiceData.serie}-${invoiceData.correlativo}` };
}
