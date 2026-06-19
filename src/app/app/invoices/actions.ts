
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';
import { startOfDay, endOfDay } from 'date-fns';
import { transformInvoiceData } from '@/lib/sunat-mapper';

/**
 * Obtiene la configuración de SUNAT (RUC, Sol, Entorno, etc.)
 */
export async function getSunatConfig() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.from('sunat_config').select('*').limit(1).single();
        if (error && error.code !== 'PGRST116') throw error;
        return { data };
    } catch (error: any) {
        console.error('Error fetching SUNAT config:', error);
        return { error: `Error al obtener la configuración: ${error.message}` };
    }
}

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

        if (error && error.code !== 'PGRST116') {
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
            
            const paymentMap = new Map(paymentDetails?.map(p => [p.serie_correlativo_factura, p.metodo_pago]));

            creditNoteItemsData = (cnItems || []).map(item => {
                const paymentMethod = paymentMap.get(item.serie_correlativo_factura);
                let motiveDescription = "Devolución por ítem";
                if (paymentMethod === 'Anulacion') {
                    motiveDescription = "Anulación de la operación";
                }
                
                return {
                    ...item,
                    motive: motiveDescription,
                    igv_type: 'Gravado - Operación Onerosa'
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

    if (ruc) query = query.eq('Ruc', ruc);
    if (serieCorrelativo) query = query.eq('serie_correlativo', serieCorrelativo);
    if (dateRange?.from) query = query.gte('fecha_emision', startOfDay(dateRange.from).toISOString());
    if (dateRange?.to) query = query.lte('fecha_emision', endOfDay(dateRange.to).toISOString());

    const { data, error } = await query;
    if (error) throw error;
    return { data };
  } catch (error: any) {
    return { error: `Error del servidor: ${error.message}` };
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

    const flatData: any[] = [];
    invoices.forEach((inv: any) => {
      const docType = inv.tipo_comprobante === '01' ? 'Factura' : (inv.tipo_comprobante === '03' ? 'Boleta' : 'N. Crédito');
      const invDetails = details?.filter(d => d.serie_correlativo_factura === inv.serie_correlativo) || [];
      
      if (invDetails.length > 0) {
        invDetails.forEach((item: any, index: number) => {
          flatData.push({
            "Fecha": inv.fecha_emision.split('T')[0],
            "Tipo": docType,
            "Documento": inv.serie_correlativo,
            "Ruc/dni": inv.Ruc,
            "Cliente": inv.cliente_nombre,
            "Sub_doc": index === 0 ? inv.subtotal : null,
            "Igv_doc": index === 0 ? inv.igv : null,
            "Total_doc": index === 0 ? inv.total : null,
            "Cod. producto": item.codigo_producto,
            "Descripcion producto": item.descripcion_producto,
            "Cantidad": item.cantidad,
            "V. unitario": item.valor_unitario,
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
            "Total_pro": 0
        });
      }
    });

    return { data: flatData };
  } catch (error: any) {
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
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
        if (error) throw error;
        revalidatePath('/invoices');
        return { success: true };
    } catch (error: any) {
        return { error: `Error al actualizar correlativo: ${error.message}` };
    }
}

/**
 * Función Maestra para Emitir Documentos Directamente a las APIs PHP
 */
export async function emitInvoiceDirectly(formData: any) {
    try {
        // 1. Limpiar y transformar los datos usando el mapeador fiel al script del usuario
        const finalPayload = transformInvoiceData(formData);
        const targetUrl = finalPayload.urlsApi.send;

        // Log para auditoría en el servidor
        console.log("=== JSON FINAL DE SALIDA (DISEÑO SOLICITADO) ===");
        console.log(JSON.stringify(finalPayload, null, 2));

        // 2. Enviar el JSON directamente al servidor PHP
        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(finalPayload)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error en API PHP: ${response.status} - ${errorText}`);
        }

        const sunatResult = await response.json();

        // 3. Si SUNAT aceptó el documento, registramos todo en Supabase
        if (sunatResult.sunat_success) {
            const supabase = createSupabaseServerClient(true);
            const doc = finalPayload.documentoSunat;
            const fullSerieCorrelativo = `${doc.serie}-${doc.correlativo}`;

            // Registrar Cabecera
            const { error: invoiceError } = await supabase
                .from('FACTURACION_SUNAT')
                .upsert({
                    serie_correlativo: fullSerieCorrelativo,
                    cliente_nombre: doc.client.rznSocial,
                    Ruc: doc.client.numDoc,
                    total: doc.mtoImpVenta,
                    subtotal: doc.subTotal,
                    igv: doc.mtoIGV,
                    fecha_emision: doc.fechaEmision,
                    tipo_comprobante: doc.tipoDoc,
                    sunat_success: true,
                    xml_request_base64: sunatResult.xml_request_base64 || null,
                    sunat_cdr_zip_base64: sunatResult.sunat_cdr_zip_base64 || null,
                    doc_afectado: doc.numDocfectado || null,
                    forma_pago: doc.formaPago?.tipo || 'Contado'
                }, { onConflict: 'serie_correlativo' });

            if (invoiceError) throw invoiceError;

            // Registrar Pagos
            if (finalPayload.pagos && finalPayload.pagos.length > 0) {
                await supabase.from('DETALLE_PAGOS').insert(finalPayload.pagos.map((p: any) => ({
                    serie_correlativo_factura: p.serie_correlativo,
                    metodo_pago: p.metodo_pago,
                    monto: p.monto
                })));
            }

            // Registrar Detalles de Productos
            if (doc.details && doc.details.length > 0) {
                await supabase.from('DETALLE_PRODUCTOS').insert(doc.details.map((d: any) => ({
                    serie_correlativo_factura: fullSerieCorrelativo,
                    codigo_producto: d.codProducto,
                    descripcion_producto: d.descripcion,
                    cantidad: d.cantidad,
                    valor_unitario: d.mtoValorUnitario,
                    total_linea: d.mtoValorVenta * (d.tipAfeIgv === 10 ? 1.18 : 1)
                })));
            }
            
            // Actualizar Correlativo
            const prefixToUpdate = doc.serie.startsWith('FF') || doc.serie.startsWith('BB') 
                ? doc.serie.substring(2) 
                : doc.serie.substring(1);
            
            await updateCorrelative(doc.tipoDoc, prefixToUpdate, formData.tienda_id);
        }

        return { data: sunatResult, error: null };

    } catch (error: any) {
        console.error("Error en emitInvoiceDirectly:", error);
        return { data: null, error: error.message };
    }
}
