
'use server';

import { supabaseClient, createSupabaseServerClient } from '@/lib/supabaseClient';

export async function getCorrelative(tipoDocCod: string, currentSeriePrefix: string, activeBranchId: string) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('series_correlativos')
            .select('serie, correlativo_actual')
            .eq('tipo_documento', tipoDocCod)
            .eq('serie_prefijo', currentSeriePrefix)
            .eq('sucursal_id', activeBranchId)
            .single();

        if (error && error.code !== 'PGRST116') { // PGRST116 means no rows found, which is ok
            throw new Error(`Error de Supabase: ${error.message}`);
        }
        
        return { data };

    } catch (error: any) {
        console.error("Error en getCorrelative action:", error);
        return { error: error.message };
    }
}


export async function getInvoiceDetails(serieCorrelativo: string) {
  try {
    const { data: invoiceData, error: invoiceError } = await supabaseClient
      .from('FACTURACION_SUNAT')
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
      .from('FACTURACION_SUNAT')
      .select('id, fecha_emision, Ruc, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante, pdf_url')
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


export async function findClientByDoc(numDoc: string) {
    const supabase = createSupabaseServerClient();
    try {
        if (!numDoc) return { data: null, error: 'Se requiere un número de documento.' };

        const { data, error } = await supabase
            .from('clients')
            .select('name, num_doc')
            .eq('num_doc', numDoc)
            .single();

        if (error) {
            if (error.code === 'PGRST116') { // No rows found
                return { data: null, error: 'Cliente no encontrado en la base de datos.' };
            }
            console.error('Supabase error finding client:', error);
            throw new Error(error.message);
        }

        return { data, error: null };
    } catch (error: any) {
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
