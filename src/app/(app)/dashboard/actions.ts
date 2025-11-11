
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfToday, endOfToday } from 'date-fns';

export async function getDashboardStats(tienda_id?: number) {
  try {
    const supabase = createSupabaseServerClient();
    const todayStart = startOfToday().toISOString();
    const todayEnd = endOfToday().toISOString();

    let serie_prefijo: string | undefined;

    // Si se provee un tienda_id, obtenemos el prefijo de esa tienda
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
        if (branchError || !branch) {
            // Si hay un error o no se encuentra la tienda, usamos un prefijo imposible para no devolver datos.
            serie_prefijo = '____';
        } else {
            serie_prefijo = branch.serie_prefijo;
        }
    }
    // Si no hay tienda_id, es un Admin y serie_prefijo queda undefined para ver todo.

    // 1. Get all invoices for today
    let invoicesQuery = supabase
      .from('FACTURACION_SUNAT')
      .select('serie_correlativo, tipo_comprobante')
      .gte('fecha_emision', todayStart)
      .lte('fecha_emision', todayEnd);

    if (serie_prefijo) {
        const facturaPrefix = `F${serie_prefijo}`;
        const boletaPrefix = `B${serie_prefijo}`;
        const ncFacturaPrefix = `FF${serie_prefijo}`;
        const ncBoletaPrefix = `BB${serie_prefijo}`;
        invoicesQuery = invoicesQuery.or(`serie_correlativo.ilike.${facturaPrefix}%,serie_correlativo.ilike.${boletaPrefix}%,serie_correlativo.ilike.${ncFacturaPrefix}%,serie_correlativo.ilike.${ncBoletaPrefix}%`);
    }

    const { data: allInvoices, error: invoicesError } = await invoicesQuery;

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
          topProduct: '-',
          topPaymentMethod: '-',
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
        const { data: saleItems, error: saleItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', saleInvoiceSerials);
        if (saleItemsError) throw new Error(`Error al obtener ítems de venta: ${saleItemsError.message}`);
        totalItemsSold = saleItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
    }
    if (creditNoteSerials.length > 0) {
        const { data: creditNoteItems, error: creditNoteItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', creditNoteSerials);
        if (creditNoteItemsError) throw new Error(`Error al obtener ítems de NC: ${creditNoteItemsError.message}`);
        const itemsToSubtract = creditNoteItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
        totalItemsSold -= itemsToSubtract;
    }


    // --- Card 3: Producto Más Vendido (Hoy) ---
    let topProduct = '-';
    if (saleInvoiceSerials.length > 0) {
        const { data: productSales, error: productSalesError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('descripcion_producto, cantidad')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (productSalesError) throw new Error(`Error al obtener venta de productos: ${productSalesError.message}`);

        if (productSales.length > 0) {
            const productCounts = productSales.reduce((acc, item) => {
                acc[item.descripcion_producto] = (acc[item.descripcion_producto] || 0) + item.cantidad;
                return acc;
            }, {} as { [key: string]: number });
            
            if(Object.keys(productCounts).length > 0) {
                topProduct = Object.entries(productCounts).sort(([, a], [, b]) => b - a)[0][0];
            }
        }
    }


    // --- Card 4: Pago Más Usado (Hoy) ---
    let topPaymentMethod = '-';
    if (saleInvoiceSerials.length > 0) {
        const { data: payments, error: paymentsError } = await supabase
            .from('DETALLE_PAGOS')
            .select('metodo_pago')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (paymentsError) throw new Error(`Error al obtener pagos: ${paymentsError.message}`);

        if (payments.length > 0) {
            const paymentCounts = payments.reduce((acc, payment) => {
                acc[payment.metodo_pago] = (acc[payment.metodo_pago] || 0) + 1;
                return acc;
            }, {} as { [key: string]: number });

            if(Object.keys(paymentCounts).length > 0) {
                topPaymentMethod = Object.entries(paymentCounts).sort(([, a], [, b]) => b - a)[0][0];
            }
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

    