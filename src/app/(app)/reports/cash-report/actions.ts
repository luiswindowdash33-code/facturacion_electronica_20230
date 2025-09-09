
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

export async function getDailyCashReport(reportDate: Date) {
  const supabase = createSupabaseServerClient();
  const startDate = startOfDay(reportDate).toISOString();
  const endDate = endOfDay(reportDate).toISOString();
  const activeBranchId = 'principal'; // Hardcoded for now, should be dynamic in a real app

  try {
    // 1. Get all invoices for the selected date and branch
    const { data: invoices, error: invoicesError } = await supabase
      .from('FACTURACION SUNAT')
      .select('serie_correlativo')
      .gte('fecha_emision', startDate)
      .lte('fecha_emision', endDate)
      .eq('sucursal_id', activeBranchId);

    if (invoicesError) {
      console.error('Error fetching invoices for report:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }

    if (!invoices || invoices.length === 0) {
      return { data: {} }; // No invoices for this date, return empty report
    }

    const serieCorrelativos = invoices.map(inv => inv.serie_correlativo);

    // 2. Get all payments related to those invoices
    const { data: payments, error: paymentsError } = await supabase
      .from('DETALLE_PAGOS')
      .select('metodo_pago, monto')
      .in('serie_correlativo_factura', serieCorrelativos);

    if (paymentsError) {
      console.error('Error fetching payment details:', paymentsError);
      throw new Error(`Error al obtener detalles de pago: ${paymentsError.message}`);
    }

    // 3. Aggregate payments by method
    const report: { [key: string]: number } = {
        Efectivo: 0,
        Tarjeta: 0,
        Yape: 0,
        Plin: 0,
    };

    if (payments) {
        for (const payment of payments) {
            if (payment.metodo_pago && typeof payment.monto === 'number') {
                if (report.hasOwnProperty(payment.metodo_pago)) {
                    report[payment.metodo_pago] += payment.monto;
                }
            }
        }
    }

    return { data: report };

  } catch (error: any) {
    console.error('Error in getDailyCashReport:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
