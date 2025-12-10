

'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';
import { startOfDay, endOfDay } from 'date-fns';
import { XMLParser } from 'fast-xml-parser';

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
  const supabase = createSupabaseServerClient();
  try {
    const { data: invoiceData, error: invoiceError } = await supabase
      .from('FACTURACION_SUNAT')
      .select('cliente_nombre, Ruc, total, subtotal, igv, forma_pago, serie_correlativo')
      .eq('serie_correlativo', serieCorrelativo)
      .single();

    if (invoiceError) {
      console.error('Error fetching invoice header:', invoiceError);
      if (invoiceError.code === 'PGRST116') { // No rows returned
        return { error: 'No se encontró el comprobante.' };
      }
      throw invoiceError;
    }

    // Paso 2 (Nuevo): Buscar el cliente en la tabla `clients` para obtener su ubigeo
    let clientData = null;
    if (invoiceData.Ruc && invoiceData.Ruc !== '-') {
        const { data: client, error: clientError } = await supabase
            .from('clients')
            .select('ubigeo')
            .eq('num_doc', invoiceData.Ruc)
            .single();

        if (clientError && clientError.code !== 'PGRST116') {
            console.error('Error fetching client ubigeo:', clientError);
        } else if (client) {
            clientData = client;
        }
    }
    
    // Unir los datos del cliente con los de la factura
    const enrichedHeader = {
        ...invoiceData,
        cliente_ubigeo: clientData?.ubigeo || null,
    };

    const { data: itemsData, error: itemsError } = await supabase
      .from('DETALLE_PRODUCTOS')
      .select('codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea')
      .eq('serie_correlativo_factura', serieCorrelativo);

    if (itemsError) {
      console.error('Error fetching invoice items:', itemsError);
      throw itemsError;
    }

    return {
      data: {
        header: enrichedHeader,
        items: itemsData,
      },
    };
  } catch (error: any) {
    console.error('Error in getInvoiceDetails:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}

export async function findInvoices({ ruc, serieCorrelativo, dateRange }: { ruc?: string; serieCorrelativo?: string, dateRange?: { from?: Date, to?: Date } }) {
  const supabase = createSupabaseServerClient();
  try {
    let query = supabase
      .from('FACTURACION_SUNAT')
      .select('id, fecha_emision, Ruc, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante')
      .order('fecha_emision', { ascending: false });

    if (ruc) {
      query = query.eq('Ruc', ruc);
    }
    if (serieCorrelativo) {
      query = query.eq('serie_correlativo', serieCorrelativo);
    }
    if (dateRange?.from) {
      query = query.gte('fecha_emision', startOfDay(dateRange.from).toISOString());
    }
    if (dateRange?.to) {
      query = query.lte('fecha_emision', endOfDay(dateRange.to).toISOString());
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
            .select('id, code, name, num_doc, address, ubigeo')
            .eq('num_doc', numDoc)
            .single();

        if (error) {
            if (error.code === 'PGRST116') { // No rows found
                 return { data: null, error: 'Cliente no encontrado en la base de datos local.', source: 'not_found' };
            }
            console.error('Supabase error finding client:', error);
            throw new Error(error.message);
        }

        return { data, error: null, source: 'local' };
    } catch (error: any) {
        return { data: null, error: `Error del servidor: ${error.message}`, source: 'error' };
    }
}


export async function updateCorrelative(tipo_documento: string, serie_prefijo: string, sucursal_id: string) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('actualizar_correlativo', {
            p_tipo_documento: tipo_documento,
            p_serie_prefijo: serie_prefijo,
            p_sucursal_id: sucursal_id,
        });
        if (error) throw new Error(`Error al actualizar correlativo: ${error.message}`);
        revalidatePath('/invoices');
        return { success: true };
    } catch (error: any) {
        console.error("Error al actualizar correlativo en Supabase:", error);
        return { error: `Error al actualizar correlativo: ${error.message}` };
    }
}

export async function checkForSuccess(serie_correlativo: string) {
    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase
        .from('FACTURACION_SUNAT')
        .select('sunat_success, xml_request_base64')
        .eq('serie_correlativo', serie_correlativo)
        .single();
    
    if (error && error.code !== 'PGRST116') {
        console.error("Error en sondeo de éxito (checkForSuccess):", error);
        return { error: error.message };
    }

    return { data };
}

export async function getLatestErrorLogId() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('log_errores_sunat')
            .select('id')
            .order('id', { ascending: false })
            .limit(1)
            .single();
        
        if (error && error.code !== 'PGRST116') {
            throw error;
        }

        return { data: data ? data.id : 0 }; // Devuelve 0 si la tabla está vacía
    } catch (e: any) {
        console.error('Error fetching latest error log ID:', e);
        return { error: e.message };
    }
}

export async function checkForNewErrorLog(lastKnownId: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('log_errores_sunat')
            .select('error_details')
            .gt('id', lastKnownId)
            .order('id', { ascending: true })
            .limit(1)
            .single();

        if (error && error.code !== 'PGRST116') {
            throw error;
        }
        
        return { data };

    } catch (e: any) {
        console.error('Catch block error in checkForNewErrorLog:', e);
        return { error: e.message };
    }
}


export async function sendWhatsApp(data: any) {
    const { to, message } = data;
    const url = process.env.WHATSAPP_API_URL;
    const token = process.env.WHATSAPP_API_TOKEN;

    if (!url || !token) {
        return { error: 'La configuración de la API de WhatsApp no está completa.' };
    }

    try {
        // Aquí iría la lógica para obtener el token de sesión de 24h
        // y luego enviar el mensaje.
        // Por ahora, solo simulamos el éxito.
        console.log(`Simulando envío a ${to}: ${message}`);
        console.log(`Usando URL: ${url} y Token (parcial): ${token.substring(0, 5)}...`);
        
        // Simulación de una llamada a la API
        // const response = await fetch(url, {
        //     method: 'POST',
        //     headers: {
        //         'Content-Type': 'application/json',
        //         'Authorization': `Bearer ${token}` // O el token de sesión
        //     },
        //     body: JSON.stringify({
        //         "number": to,
        //         "message": message,
        //         // ... otros parámetros como el archivo
        //     })
        // });
        
        // if (!response.ok) {
        //     const errorData = await response.json();
        //     throw new Error(errorData.message || 'Error en el servidor de WhatsApp');
        // }

        return { success: true };

    } catch (error: any) {
        console.error("Error en sendWhatsApp:", error);
        return { error: error.message };
    }
}

export async function registerCreditNotePayment(serieCorrelativo: string, monto: number, metodoPago: string) {
  const supabase = createSupabaseServerClient();
  try {
      const { error } = await supabase
          .from('DETALLE_PAGOS')
          .insert({
              serie_correlativo_factura: serieCorrelativo,
              monto: monto, // Será negativo
              metodo_pago: metodoPago
          });
      if (error) throw error;
      return { success: true };
  } catch(error: any) {
      console.error("Error registering credit note payment:", error);
      return { error: `No se pudo registrar el reembolso: ${error.message}`};
  }
}

export async function getAffectedDocumentInfo(serieCorrelativo: string) {
    const supabase = createSupabaseServerClient();
    try {
        // 1. Buscar las notas de crédito relacionadas a la factura original.
        const { data: creditNotesHeaders, error: cnError } = await supabase
            .from('FACTURACION_SUNAT')
            .select('serie_correlativo, xml_request_base64')
            .eq('doc_afectado', serieCorrelativo);

        if (cnError) {
            throw new Error(`Error al buscar notas de crédito: ${cnError.message}`);
        }

        if (!creditNotesHeaders || creditNotesHeaders.length === 0) {
            return { data: null }; // No hay notas de crédito, no hay nada más que hacer.
        }
        
        // 2. Extraer los `serie_correlativo` de todas las NC encontradas.
        const creditNoteSerials = creditNotesHeaders.map(nc => nc.serie_correlativo);

        // 3. Buscar todos los items de esas notas de crédito en DETALLE_PRODUCTOS.
        const { data: allCreditNoteItems, error: itemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('serie_correlativo_factura, codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea')
            .in('serie_correlativo_factura', creditNoteSerials);

        if (itemsError) {
             throw new Error(`Error al buscar ítems de las notas de crédito: ${itemsError.message}`);
        }
        
        const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true });

        // 4. Procesar y combinar la información, asegurando que cada item se asocie con su NC.
        const creditNotesInfo = creditNotesHeaders.map(ncHeader => {
            let motivo = 'No especificado';
            if (ncHeader.xml_request_base64) {
                try {
                    const parsedXml = parser.parse(ncHeader.xml_request_base64);
                    const creditNoteNode = parsedXml.CreditNote;
                    motivo = creditNoteNode?.DiscrepancyResponse?.Description || 'No especificado';
                } catch (e: any) {
                    console.error("Error parsing XML for credit note motive:", e);
                    motivo = 'Error al leer motivo del XML.';
                }
            }
            
            // Filtrar los items que pertenecen a esta nota de crédito específica.
            const itemsForThisNC = allCreditNoteItems?.filter(item => item.serie_correlativo_factura === ncHeader.serie_correlativo) || [];
            
            return { 
                serie_correlativo: ncHeader.serie_correlativo, 
                motivo: motivo,
                items: itemsForThisNC.map(item => ({
                    ...item,
                    cantidad: Number(item.cantidad),
                    valor_unitario: Number(item.valor_unitario),
                    total_linea: Number(item.total_linea)
                }))
            };
        });
        
        return { data: creditNotesInfo };

    } catch (error: any) {
        console.error("Error en getAffectedDocumentInfo:", error);
        return { error: `No se pudo procesar la información del documento: ${error.message}` };
    }
}
