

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
    // 1. Obtener la cabecera de la factura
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

    // 2. Buscar el ubigeo del cliente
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
    
    const enrichedHeader = {
        ...invoiceData,
        cliente_ubigeo: clientData?.ubigeo || null,
    };
    
    // 3. Obtener los ítems de la factura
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
        const { data: creditNotesHeaders, error: cnError } = await supabase
            .from('FACTURACION_SUNAT')
            .select('serie_correlativo, xml_request_base64')
            .eq('doc_afectado', serieCorrelativo);

        if (cnError) {
            throw new Error(`Error al buscar notas de crédito: ${cnError.message}`);
        }

        if (!creditNotesHeaders || creditNotesHeaders.length === 0) {
            return { data: [] };
        }
        
        const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true });
        const creditNotesInfo = [];

        for (const ncHeader of creditNotesHeaders) {
            let motivo = 'No especificado';
            if (ncHeader.xml_request_base64) {
                try {
                    // El XML se guarda como texto, no es necesario decodificar desde base64
                    const parsedXml = parser.parse(ncHeader.xml_request_base64);
                    const creditNoteNode = parsedXml.CreditNote;
                    const discrepancyResponse = creditNoteNode?.DiscrepancyResponse;
                    
                    if (discrepancyResponse && discrepancyResponse.Description) {
                        motivo = Array.isArray(discrepancyResponse.Description) 
                            ? discrepancyResponse.Description[0] 
                            : discrepancyResponse.Description;
                    }

                } catch (e: any) {
                    console.error(`Error parsing XML for NC ${ncHeader.serie_correlativo}:`, e);
                    motivo = 'Error al leer motivo del XML.';
                }
            }

            const { data: itemsForThisNC, error: itemsError } = await supabase
                .from('DETALLE_PRODUCTOS')
                .select('serie_correlativo_factura, codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea')
                .eq('serie_correlativo_factura', ncHeader.serie_correlativo);

            if (itemsError) {
                console.warn(`No se pudieron cargar los ítems para la N.C. ${ncHeader.serie_correlativo}: ${itemsError.message}`);
                continue;
            }

            creditNotesInfo.push({
                serie_correlativo: ncHeader.serie_correlativo,
                motivo: motivo,
                items: itemsForThisNC || []
            });
        }
        
        return { data: creditNotesInfo };

    } catch (error: any) {
        console.error("Error en getAffectedDocumentInfo:", error);
        return { error: `No se pudo procesar la información del documento: ${error.message}` };
    }
}


export async function createAndSubmitInvoice(invoiceData: any) {
    try {
        const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
        if (!API_URL) {
            throw new Error("La URL del webhook de n8n no está configurada.");
        }
        
        const response = await fetch(API_URL, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(invoiceData) 
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error("Error response from n8n:", errorText);
            throw new Error(`Error en la API: ${response.status} - ${errorText}`);
        }
        
        const responseData = await response.json();
        return { success: true, data: responseData };

    } catch (error: any) {
       console.error("Error al emitir comprobante:", error);
       return { success: false, error: `No se pudo conectar con el servicio de facturación: ${error.message}` };
    }
}

    
