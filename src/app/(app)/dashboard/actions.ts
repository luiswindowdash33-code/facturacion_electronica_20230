'use server';

import { supabaseClient } from '@/lib/supabaseClient';
import { startOfToday, endOfToday } from 'date-fns';

export async function getDashboardStats() {
  try {
    const todayStart = startOfToday().toISOString();
    const todayEnd = endOfToday().toISOString();

    // 1. Get all invoices for today
    const { data: allInvoices, error: invoicesError } = await supabaseClient
      .from('FACTURACION SUNAT')
      .select('serie_correlativo, tipo_comprobante')
      .gte('fecha_emision', todayStart)
      .lte('fecha_emision', todayEnd);

    if (invoicesError) {
      console.error('Error fetching invoices:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }
    
    // --- Card 1: Comprobantes del Día ---
    const dailyInvoicesCount = allInvoices.length;

    if (allInvoices.length === 0) {
      return { 
        data: {
          dailyInvoicesCount: 0,
          totalItemsSold: 0,
          topProduct: 'N/A',
          topPaymentMethod: 'N/A',
        }
      };
    }

    const saleInvoiceSerials = allInvoices
      .filter(inv => inv.tipo_comprobante !== '07')
      .map(inv => inv.serie_correlativo);
      
    const creditNoteSerials = allInvoices
      .filter(inv => inv.tipo_comprobante === '07')
      .map(inv => inv.serie_correlativo);

    // --- Card 2: Ítems Vendidos (Hoy) ---
    let totalItemsSold = 0;
    if (saleInvoiceSerials.length > 0) {
        const { data: saleItems, error: saleItemsError } = await supabaseClient
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', saleInvoiceSerials);
        if (saleItemsError) throw new Error(`Error al obtener ítems de venta: ${saleItemsError.message}`);
        totalItemsSold = saleItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
    }
    if (creditNoteSerials.length > 0) {
        const { data: creditNoteItems, error: creditNoteItemsError } = await supabaseClient
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', creditNoteSerials);
        if (creditNoteItemsError) throw new Error(`Error al obtener ítems de NC: ${creditNoteItemsError.message}`);
        const itemsToSubtract = creditNoteItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
        totalItemsSold -= itemsToSubtract;
    }


    // --- Card 3: Producto Más Vendido (Hoy) ---
    let topProduct = 'N/A';
    if (saleInvoiceSerials.length > 0) {
        const { data: productSales, error: productSalesError } = await supabaseClient
            .from('DETALLE_PRODUCTOS')
            .select('descripcion_producto, cantidad')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (productSalesError) throw new Error(`Error al obtener venta de productos: ${productSalesError.message}`);

        if (productSales.length > 0) {
            const productCounts = productSales.reduce((acc, item) => {
                acc[item.descripcion_producto] = (acc[item.descripcion_producto] || 0) + item.cantidad;
                return acc;
            }, {} as { [key: string]: number });
            
            topProduct = Object.entries(productCounts).sort(([, a], [, b]) => b - a)[0][0];
        }
    }


    // --- Card 4: Pago Más Usado (Hoy) ---
    let topPaymentMethod = 'N/A';
    if (saleInvoiceSerials.length > 0) {
        const { data: payments, error: paymentsError } = await supabaseClient
            .from('DETALLE_PAGOS')
            .select('metodo_pago')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (paymentsError) throw new Error(`Error al obtener pagos: ${paymentsError.message}`);

        if (payments.length > 0) {
            const paymentCounts = payments.reduce((acc, payment) => {
                acc[payment.metodo_pago] = (acc[payment.metodo_pago] || 0) + 1;
                return acc;
            }, {} as { [key: string]: number });

            topPaymentMethod = Object.entries(paymentCounts).sort(([, a], [, b]) => b - a)[0][0];
        }
    }

    return { 
      data: {
        dailyInvoicesCount,
        totalItemsSold,
        topProduct,
        topPaymentMethod,
      }
    };

  } catch (error: any) {
    console.error('Error in getDashboardStats:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
