
'use server';

import { supabaseClient } from '@/lib/supabaseClient';

export async function getInvoiceDetails(serieCorrelativo: string) {
  try {
    const { data: invoiceData, error: invoiceError } = await supabaseClient
      .from('FACTURACION SUNAT')
      .select('cliente_nombre, Ruc, total, subtotal, igv')
      .eq('serie_correlativo', serieCorrelativo)
      .single();

    if (invoiceError) {
      console.error('Error fetching invoice header:', invoiceError);
      if (invoiceError.code === 'PGRST116') { // No rows returned
        return { error: 'No se encontró el comprobante.' };
      }
      throw invoiceError;
    }

    const { data: itemsData, error: itemsError } = await supabaseClient
      .from('DETALLE_PRODUCTOS')
      .select('codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea')
      .eq('serie_correlativo_factura', serieCorrelativo);

    if (itemsError) {
      console.error('Error fetching invoice items:', itemsError);
      throw itemsError;
    }

    return {
      data: {
        header: invoiceData,
        items: itemsData,
      },
    };
  } catch (error: any) {
    console.error('Error in getInvoiceDetails:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}

export async function findInvoices({ ruc, serieCorrelativo }: { ruc?: string; serieCorrelativo?: string }) {
  try {
    let query = supabaseClient
      .from('FACTURACION SUNAT')
      .select('id, fecha_emision, Ruc, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante, pdf_url, xml_request_base64, sunat_cdr_zip_base64, sunat_qr_value')
      .order('fecha_emision', { ascending: false });

    if (ruc) {
      query = query.eq('Ruc', ruc);
    }
    if (serieCorrelativo) {
      query = query.eq('serie_correlativo', serieCorrelativo);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching invoices:', error);
      throw error;
    }

    return { data };
  } catch (error: any) {
    console.error('Error in findInvoices:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
