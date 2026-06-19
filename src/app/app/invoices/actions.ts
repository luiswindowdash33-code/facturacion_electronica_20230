'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';
import { startOfDay, endOfDay } from 'date-fns';
import { transformInvoiceData } from '@/lib/sunat-mapper';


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
      .select('cliente_nombre, Ruc, total, subtotal, igv, forma_pago, serie_correlativo, fecha_emision, tipo_comprobante')
      .eq('serie_correlativo', serieCorrelativo)
      .in('tipo_comprobante', ['01', '03'])
      .single();

    if (invoiceError) {
      console.error('Error fetching invoice header:', invoiceError);
      if (invoiceError.code === 'PGRST116') {
        return { error: `No se encontró una Factura o Boleta con el número ${serieCorrelativo}.` };
      }
      throw invoiceError;
    }

    const { data: mainItemsData, error: mainItemsError } = await supabase
      .from('DETALLE_PRODUCTOS')
      .select('codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea')
      .eq('serie_correlativo_factura', serieCorrelativo);

    if (mainItemsError) throw mainItemsError;
    
    const { data: creditNotes, error: creditNotesError } = await supabase
        .from('FACTURACION_SUNAT')
        .select('serie_correlativo, sunat_success')
        .eq('doc_afectado', serieCorrelativo)
        .eq('tipo_comprobante', '07');
    
    if (creditNotesError) throw creditNotesError;

    let creditNoteItemsData: any[] = [];
    if (creditNotes && creditNotes.length > 0) {
        const validCreditNoteSeries = creditNotes
            .filter(nc => nc.sunat_success)
            .map(nc => nc.serie_correlativo);
        
        if (validCreditNoteSeries.length > 0) {
            const { data: cnItems, error: cnItemsError } = await supabase
                .from('DETALLE_PRODUCTOS')
                .select('codigo_producto, descripcion_producto, cantidad, valor_unitario, total_linea, serie_correlativo_factura')
                .in('serie_correlativo_factura', validCreditNoteSeries);

            if (cnItemsError) throw cnItemsError;
            
            const { data: paymentDetails, error: paymentError } = await supabase
                .from('DETALLE_PAGOS')
                .select('serie_correlativo_factura, metodo_pago')
                .in('serie_correlativo_factura', validCreditNoteSeries);
            
            if (paymentError) {
                 console.warn("Could not fetch payment details for credit notes:", paymentError.message);
            }

            const paymentMap = new Map(paymentDetails?.map(p => [p.serie_correlativo_factura, p.metodo_pago]));

            creditNoteItemsData = (cnItems || []).map(item => {
                const paymentMethod = paymentMap.get(item.serie_correlativo_factura);
                let motiveDescription = "Devolución por ítem"; // Default
                if (paymentMethod === 'Anulacion') {
                    motiveDescription = "Anulación de la operación";
                }
                
                return {
                    ...item,
                    motive: motiveDescription,
                    igv_type: 'Gravado - Operación Onerosa' // Asignar un valor por defecto
                };
            });
        }
    }

    let clientData = null;
    if (invoiceData.Ruc && invoiceData.Ruc !== '-') {
        const { data: client, error: clientError } = await supabase
            .from('clients')
            .select('ubigeo')
            .eq('num_doc', invoiceData.Ruc)
            .single();

        if (!clientError && client) clientData = client;
    }
    
    const enrichedHeader = {
        ...invoiceData,
        cliente_ubigeo: clientData?.ubigeo || null,
    };

    return {
      data: {
        header: enrichedHeader,
        items: mainItemsData || [],
        creditNoteItems: creditNoteItemsData,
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

export async function findInvoicesWithDetails({ ruc, serieCorrelativo, dateRange }: { ruc?: string; serieCorrelativo?: string, dateRange?: { from?: Date, to?: Date } }) {
  const supabase = createSupabaseServerClient();
  try {
    let query = supabase
      .from('FACTURACION_SUNAT')
      .select('id, fecha_emision, Ruc, cliente_nombre, serie_correlativo, total, subtotal, igv, tipo_comprobante')
      .order('fecha_emision', { ascending: false });

    if (ruc) query = query.eq('Ruc', ruc);
    if (serieCorrelativo) query = query.eq('serie_correlativo', serieCorrelativo);
    if (dateRange?.from) query = query.gte('fecha_emision', startOfDay(dateRange.from).toISOString());
    if (dateRange?.to) query = query.lte('fecha_emision', endOfDay(dateRange.to).toISOString());

    const { data: invoices, error: invError } = await query;
    if (invError) throw invError;
    
    if (!invoices || invoices.length === 0) return { data: [] };

    const serials = invoices.map(i => i.serie_correlativo);
    const { data: details, error: detError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('*')
        .in('serie_correlativo_factura', serials);

    if (detError) throw detError;

    // Aplanar los datos para el Excel con Lógica de Primera Fila y Cálculos de Ítem
    const flatData: any[] = [];
    invoices.forEach((inv: any) => {
      const docType = inv.tipo_comprobante === '01' ? 'Factura' : (inv.tipo_comprobante === '03' ? 'Boleta' : 'N. Crédito');
      const invDetails = details?.filter(d => d.serie_correlativo_factura === inv.serie_correlativo) || [];
      
      if (invDetails.length > 0) {
        invDetails.forEach((item: any, index: number) => {
          const subtotalProducto = (item.valor_unitario || 0) * (item.cantidad || 0);
          const igvProducto = subtotalProducto * 0.18;

          flatData.push({
            "Fecha": inv.fecha_emision.split('T')[0],
            "Tipo": docType,
            "Documento": inv.serie_correlativo,
            "Ruc/dni": inv.Ruc,
            "Cliente": inv.cliente_nombre,
            // Solo poblamos los montos de cabecera en la primera fila del comprobante
            "Sub_doc": index === 0 ? inv.subtotal : null,
            "Igv_doc": index === 0 ? inv.igv : null,
            "Total_doc": index === 0 ? inv.total : null,
            "Cod. producto": item.codigo_producto,
            "Descripcion producto": item.descripcion_producto,
            "Cantidad": item.cantidad,
            "V. unitario": item.valor_unitario,
            "Sub_prod": subtotalProducto,
            "Igv_pro": igvProducto,
            "Total_pro": item.total_linea
          });
        });
      } else {
        flatData.push({
            "Fecha": inv.fecha_emision.split('T')[0],
            "Tipo": docType,
            "Documento": inv.serie_correlativo,
            "Ruc/dni": inv.Ruc,
            "Cliente": inv.cliente_nombre,
            "Sub_doc": inv.subtotal,
            "Igv_doc": inv.igv,
            "Total_doc": inv.total,
            "Cod. producto": "-",
            "Descripcion producto": "-",
            "Cantidad": 0,
            "V. unitario": 0,
            "Sub_prod": 0,
            "Igv_pro": 0,
            "Total_pro": 0
        });
      }
    });

    return { data: flatData };
  } catch (error: any) {
    console.error('Error in findInvoicesWithDetails:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}


export async function findClientByDoc(numDoc: string, tiendaId?: number) {
    const supabase = createSupabaseServerClient();
    try {
        if (!numDoc) return { data: null, error: 'Se requiere un número de documento.' };

        let query = supabase
            .from('clients')
            .select('id, code, name, num_doc, address, ubigeo')
            .eq('num_doc', numDoc);

        if (tiendaId) {
            query = query.eq('tienda_id', tiendaId);
        }

        const { data: localData, error: localError } = await query.maybeSingle();

        if (localError) {
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        if (localData) {
            return { data: localData, error: null, source: 'local' };
        }
        
        return { data: null, error: 'Cliente no encontrado en la base de datos local.', source: 'not_found' };

    } catch (error: any) {
        console.error('Error en findClientByDoc:', error);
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

// Nueva función para obtener solo la info necesaria del doc afectado
export async function getAffectedDocumentInfo(serieCorrelativo: string) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('FACTURACION_SUNAT')
            .select('tipo_comprobante, serie_correlativo, Ruc, cliente_nombre, cliente_ubigeo')
            .eq('serie_correlativo', serieCorrelativo)
            .in('tipo_comprobante', ['01', '03'])
            .single();

        if (error) throw error;
        return { data };
    } catch (error: any) {
        return { error: `Error al obtener documento afectado: ${error.message}` };
    }
}

/**
 * Función Maestra para Emitir Documentos Directamente a las APIs PHP
 * @param formData Datos "sucios" del formulario
 */
export async function emitInvoiceDirectly(formData: any) {
    try {
        // 1. Limpiar y transformar los datos usando tu mapeador exacto
        const { documentoSunat, urlsApi, pagos } = transformInvoiceData(formData);
        const targetUrl = urlsApi.send;

        // 2. Enviar el JSON directamente a tu servidor PHP
        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(documentoSunat)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error en API PHP: ${response.status} - ${errorText}`);
        }

        const sunatResult = await response.json();

        // 3. Si SUNAT aceptó el documento, registramos todo en nuestra base de datos local
        if (sunatResult.sunat_success) {
            const supabase = createSupabaseServerClient(true);
            const fullSerieCorrelativo = `${documentoSunat.serie}-${documentoSunat.correlativo}`;

            // A. Registrar Cabecera
            const { error: invoiceError } = await supabase
                .from('FACTURACION_SUNAT')
                .upsert({
                    serie_correlativo: fullSerieCorrelativo,
                    cliente_nombre: documentoSunat.client.rznSocial,
                    Ruc: documentoSunat.client.numDoc,
                    total: documentoSunat.mtoImpVenta,
                    subtotal: documentoSunat.subTotal,
                    igv: documentoSunat.mtoIGV,
                    fecha_emision: documentoSunat.fechaEmision,
                    tipo_comprobante: documentoSunat.tipoDoc,
                    sunat_success: true,
                    xml_request_base64: sunatResult.xml_request_base64 || null,
                    sunat_cdr_zip_base64: sunatResult.sunat_cdr_zip_base64 || null,
                    doc_afectado: documentoSunat.numDocfectado || null,
                    forma_pago: documentoSunat.formaPago?.tipo || 'Contado'
                }, { onConflict: 'serie_correlativo' });

            if (invoiceError) throw invoiceError;

            // B. Registrar Pagos
            if (pagos && pagos.length > 0) {
                await supabase.from('DETALLE_PAGOS').insert(pagos.map((p: any) => ({
                    serie_correlativo_factura: p.serie_correlativo,
                    metodo_pago: p.metodo_pago,
                    monto: p.monto
                })));
            }

            // C. Registrar Detalles de Productos
            if (documentoSunat.details && documentoSunat.details.length > 0) {
                await supabase.from('DETALLE_PRODUCTOS').insert(documentoSunat.details.map((d: any) => ({
                    serie_correlativo_factura: fullSerieCorrelativo,
                    codigo_producto: d.codProducto,
                    descripcion_producto: d.descripcion,
                    cantidad: d.cantidad,
                    valor_unitario: d.mtoValorUnitario,
                    total_linea: d.mtoValorVenta * (d.tipAfeIgv === 10 ? 1.18 : 1)
                })));
            }
            
            // D. Actualizar Correlativo en la DB
            await updateCorrelative(documentoSunat.tipoDoc, documentoSunat.serie.substring(0, 2) === 'FF' ? documentoSunat.serie.substring(2) : documentoSunat.serie.substring(1), formData.tienda_id);
        }

        return { data: sunatResult, error: null };

    } catch (error: any) {
        console.error("Error en emitInvoiceDirectly:", error);
        return { data: null, error: error.message };
    }
}
