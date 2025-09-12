
'use server';

import { supabaseClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

export async function getCashReportByDateRange(dateRange: { from: Date; to: Date }) {
  const startDate = startOfDay(dateRange.from).toISOString();
  const endDate = endOfDay(dateRange.to).toISOString();

  try {
    // 1. Get all invoices for the selected date range, including their totals and client names
    const { data: invoices, error: invoicesError } = await supabaseClient
      .from('FACTURACION SUNAT')
      .select('id, fecha_emision, serie_correlativo, cliente_nombre, total, tipo_comprobante, documento_afectado, motivo_nota')
      .gte('fecha_emision', startDate)
      .lte('fecha_emision', endDate)
      .order('fecha_emision', { ascending: true });

    if (invoicesError) {
      console.error('Error fetching invoices for report:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }
    
    if (!invoices || invoices.length === 0) {
      return { 
        data: { 
          summary: { Efectivo: 0, Tarjeta: 0, Yape: 0, Plin: 0 },
          invoices: [] 
        } 
      };
    }

    const serieCorrelativos = invoices.map(inv => inv.serie_correlativo);

    // 2. Get all payments related to those invoices
    const { data: payments, error: paymentsError } = await supabaseClient
      .from('DETALLE_PAGOS')
      .select('serie_correlativo_factura, metodo_pago, monto')
      .in('serie_correlativo_factura', serieCorrelativos);

    if (paymentsError) {
      console.error('Error fetching payment details:', paymentsError);
      throw new Error(`Error al obtener detalles de pago: ${paymentsError.message}`);
    }

    // 3. Aggregate payments for the summary
    const summary: { [key: string]: number } = {
        Efectivo: 0,
        Tarjeta: 0,
        Yape: 0,
        Plin: 0,
    };

    if (payments) {
        for (const payment of payments) {
            if (payment.metodo_pago && typeof payment.monto === 'number') {
                const methodName = payment.metodo_pago.charAt(0).toUpperCase() + payment.metodo_pago.slice(1).toLowerCase();
                if (summary.hasOwnProperty(methodName)) {
                    summary[methodName] += payment.monto;
                }
            }
        }
    }
    
    // For credit notes, their negative total should be reflected in the summary.
    // Since payment methods might not be stored for credit notes, we adjust the summary based on their total.
    invoices.forEach(invoice => {
        if (invoice.tipo_comprobante === '07') {
           // We assume credit notes are paid in "Efectivo" for simplicity, as they reduce the cash total.
           summary.Efectivo += invoice.total;
        }
    });


    // 4. Map payments to each invoice for the detailed view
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
            summary,
            invoices: detailedInvoices
        }
    };

  } catch (error: any) {
    console.error('Error in getCashReportByDateRange:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
