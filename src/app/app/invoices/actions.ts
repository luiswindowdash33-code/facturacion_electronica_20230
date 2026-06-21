'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { revalidatePath } from 'next/cache';
import { startOfDay, endOfDay } from 'date-fns';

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
    const supabase = createSupabaseServerClient(true);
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
 * Replica exactamente la lógica de los 3 nodos de guardado de n8n.
 */
export async function emitInvoiceDirectly(payload: any, tienda_id: number) {
    try {
        const targetUrl = "http://localhost/FACTURACION-SUNAT/public/api_gateway.php";

        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error en API PHP: ${response.status} - ${errorText}`);
        }

        const sunatResult = await response.json();
        const supabase = createSupabaseServerClient(true);

        // ============================================================
        // LÓGICA DE FILTRO (IF) - IGUAL QUE n8n
        // ============================================================
        if (!sunatResult.sunat_success) {
            // PASO ERROR: Guardar en log_errores_sunat
            await supabase.from('log_errores_sunat').insert({
                error_details: sunatResult
            });
        } 
        else {
            // ============================================================
            // PASO ÉXITO: REGISTRO EN 3 TABLAS (Replicando Lógica n8n)
            // ============================================================
            const doc = payload.documentoSunat;
            const isNC = doc.tipoDoc === "07";
            const signo = isNC ? -1 : 1;
            const serie_correlativo = `${doc.serie}-${doc.correlativo}`;

            // ------------------------------------------------------------
            // 1. TABLA: FACTURACION_SUNAT (Mapeo de los 16 campos)
            // ------------------------------------------------------------
            const headerData = {
                serie_correlativo: serie_correlativo,                      // 1
                tipo_comprobante: doc.tipoDoc,                             // 2
                moneda: doc.tipoMoneda || 'PEN',                           // 3
                forma_pago: doc.formaPago ? doc.formaPago.tipo : 'Contado',// 4
                cliente_documento: doc.client.tipoDoc,                     // 5
                cliente_nombre: doc.client.rznSocial,                      // 6
                subtotal: signo * Math.abs(doc.mtoOperGravadas),           // 7 (Lógica n8n Code1)
                igv: signo * Math.abs(doc.totalImpuestos),                 // 8 (Lógica n8n Code1)
                total: signo * Math.abs(doc.mtoImpVenta),                  // 9 (Lógica n8n Code1)
                sunat_success: true,                                       // 10
                sunat_cdr_zip_base64: sunatResult.xml_cdr || null,         // 11
                xml_request_base64: sunatResult.xml_firmado || null,       // 12
                pdf: null,                                                 // 13
                doc_afectado: isNC ? doc.numDocfectado : null,             // 14
                fecha_emision: doc.fechaEmision,                           // 15
                Ruc: doc.client.numDoc                                     // 16
            };

            await supabase.from('FACTURACION_SUNAT').upsert(headerData, { onConflict: 'serie_correlativo' });

            // ------------------------------------------------------------
            // 2. TABLA: DETALLE_PRODUCTOS (Mapeo multi-fila del nodo Code)
            // ------------------------------------------------------------
            if (Array.isArray(doc.details)) {
                const itemsToInsert = doc.details.map((producto: any) => {
                    const total_linea = producto.cantidad * producto.mtoPrecioUnitario * signo;
                    return {
                        fecha_emision: doc.fechaEmision,
                        codigo_producto: producto.codProducto,
                        serie_correlativo_factura: serie_correlativo,
                        descripcion_producto: producto.descripcion,
                        cantidad: producto.cantidad * signo,
                        valor_unitario: producto.mtoValorUnitario,
                        precio_unitario: producto.mtoPrecioUnitario,
                        total_linea: total_linea
                    };
                });
                await supabase.from('DETALLE_PRODUCTOS').insert(itemsToInsert);
            }

            // ------------------------------------------------------------
            // 3. TABLA: DETALLE_PAGOS (Mapeo del nodo Split Out)
            // ------------------------------------------------------------
            const pagosData = payload.pagos || [];
            if (pagosData.length > 0) {
                // El transformador ya calculó los montos negativos para NC
                await supabase.from('DETALLE_PAGOS').insert(pagosData);
            }

            // ------------------------------------------------------------
            // ACTUALIZACIÓN DE CORRELATIVO EN APP
            // ------------------------------------------------------------
            const prefixToUpdate = doc.serie.startsWith('FF') || doc.serie.startsWith('BB') 
                ? doc.serie.substring(2) 
                : doc.serie.substring(1);
            
            await updateCorrelative(doc.tipoDoc, prefixToUpdate, String(tienda_id));
        }

        return { data: sunatResult, error: null };

    } catch (error: any) {
        console.error("Error en emitInvoiceDirectly:", error);
        return { data: null, error: error.message };
    }
}
