

'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

export async function getCashReportByDateRange(dateRange: { from: Date; to: Date }, tienda_id?: number) {
  const startDate = startOfDay(dateRange.from).toISOString();
  const endDate = endOfDay(dateRange.to).toISOString();

  try {
    const supabase = createSupabaseServerClient();
    
    let serie_prefijo: string | undefined;

    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
        if (branchError || !branch) {
            serie_prefijo = '____';
        } else {
            serie_prefijo = branch.serie_prefijo;
        }
    }

    let invoicesQuery = supabase
      .from('FACTURACION_SUNAT')
      .select('id, fecha_emision, serie_correlativo, cliente_nombre, total, tipo_comprobante, doc_afectado')
      .gte('fecha_emision', startDate)
      .lte('fecha_emision', endDate)
      .order('fecha_emision', { ascending: true });

    if (serie_prefijo) {
        const facturaPrefix = `F${serie_prefijo}`;
        const boletaPrefix = `B${serie_prefijo}`;
        const ncFacturaPrefix = `FF${serie_prefijo}`;
        const ncBoletaPrefix = `BB${serie_prefijo}`;
        invoicesQuery = invoicesQuery.or(`serie_correlativo.ilike.${facturaPrefix}%,serie_correlativo.ilike.${boletaPrefix}%,serie_correlativo.ilike.${ncFacturaPrefix}%,serie_correlativo.ilike.${ncBoletaPrefix}%`);
    }

    const { data: invoices, error: invoicesError } = await invoicesQuery;

    if (invoicesError) {
      console.error('Error fetching invoices for report:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }
    
    if (!invoices || invoices.length === 0) {
      return { 
        data: { 
          summary: { IngresosEfectivo: 0, SalidasEfectivoNC: 0, Tarjeta: 0, Yape: 0, Plin: 0, SaldoAFavor: 0, EfectivoNeto: 0, TarjetaNeto: 0, YapeNeto: 0, PlinNeto: 0 },
          invoices: [] 
        } 
      };
    }

    const serieCorrelativos = invoices.map(inv => inv.serie_correlativo);

    const { data: payments, error: paymentsError } = await supabase
      .from('DETALLE_PAGOS')
      .select('serie_correlativo_factura, metodo_pago, monto')
      .in('serie_correlativo_factura', serieCorrelativos);

    if (paymentsError) {
      console.error('Error fetching payment details:', paymentsError);
      throw new Error(`Error al obtener detalles de pago: ${paymentsError.message}`);
    }

    const annulledInvoiceSerials = new Set<string>();
    if (payments) {
        const annulmentPayments = payments.filter(p => p.metodo_pago === 'Anulacion');
        const annulmentCreditNoteSerials = new Set(annulmentPayments.map(p => p.serie_correlativo_factura));
        
        invoices.forEach(inv => {
            if (inv.doc_afectado && annulmentCreditNoteSerials.has(inv.serie_correlativo)) {
                annulledInvoiceSerials.add(inv.doc_afectado);
            }
        });
    }

    const summary: { [key: string]: number } = {
        IngresosEfectivo: 0,
        SalidasEfectivoNC: 0,
        Tarjeta: 0,
        Yape: 0,
        Plin: 0,
        SaldoAFavor: 0,
        Anulacion: 0
    };

    if (payments) {
        for (const payment of payments) {
            if (annulledInvoiceSerials.has(payment.serie_correlativo_factura)) {
                continue;
            }

            if (payment.metodo_pago && typeof payment.monto === 'number') {
                const isCreditNotePayment = payment.monto < 0;
                
                if (payment.metodo_pago.toLowerCase() === 'efectivo') {
                    if(isCreditNotePayment) summary.SalidasEfectivoNC += payment.monto;
                    else summary.IngresosEfectivo += payment.monto;
                } else if (payment.metodo_pago.toLowerCase() === 'saldoafavor') {
                    summary.SaldoAFavor += payment.monto;
                } else if (payment.metodo_pago.toLowerCase() === 'anulacion') {
                    summary.Anulacion += payment.monto;
                } else if (summary.hasOwnProperty(payment.metodo_pago)) {
                    summary[payment.metodo_pago] += payment.monto;
                }
            }
        }
    }
    
    // Calcular valores netos
    const EfectivoNeto = summary.IngresosEfectivo + summary.SalidasEfectivoNC;
    const TarjetaNeto = summary.Tarjeta; // Asumiendo que las devoluciones de tarjeta se manejan aparte
    const YapeNeto = summary.Yape;
    const PlinNeto = summary.Plin;

    const detailedInvoices = invoices.map(invoice => {
      const invoicePayments = payments?.filter(p => p.serie_correlativo_factura === invoice.serie_correlativo) || [];
      return {
        ...invoice,
        payments: invoicePayments.map(p => ({
          method: p.metodo_pago,
          amount: p.monto
        }))
      };
    });

    return { 
        data: {
            summary: { ...summary, EfectivoNeto, TarjetaNeto, YapeNeto, PlinNeto },
            invoices: detailedInvoices
        }
    };

  } catch (error: any) {
    console.error('Error in getCashReportByDateRange:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
