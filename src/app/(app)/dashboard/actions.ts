
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfToday, endOfToday } from 'date-fns';

export async function getDashboardStats(tienda_id?: number) {
  try {
    const supabase = createSupabaseServerClient();
    const todayStart = startOfToday().toISOString();
    const todayEnd = endOfToday().toISOString();

    // 1. Obtener TODOS los comprobantes del día sin filtro inicial de serie.
    const { data: allInvoices, error: invoicesError } = await supabase
      .from('FACTURACION_SUNAT')
      .select('id, serie_correlativo, tipo_comprobante, forma_pago, total')
      .gte('fecha_emision', todayStart)
      .lte('fecha_emision', todayEnd);
    
    if (invoicesError) {
      console.error('Error fetching invoices:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }
    
    let filteredInvoices = allInvoices || [];

    // 2. Si se especifica una tienda (tienda_id), AHORA filtramos la lista obtenida.
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
            
        if (branchError) {
             console.error(`Error fetching branch prefix for tienda_id ${tienda_id}:`, branchError);
        }

        if (branch?.serie_prefijo) {
            const prefix = branch.serie_prefijo;
            filteredInvoices = filteredInvoices.filter(inv => 
                inv.serie_correlativo.startsWith(`F${prefix}`) ||
                inv.serie_correlativo.startsWith(`B${prefix}`) ||
                inv.serie_correlativo.startsWith(`FF${prefix}`) ||
                inv.serie_correlativo.startsWith(`BB${prefix}`)
            );
        } else {
             filteredInvoices = []; // Si no se encuentra prefijo, no mostrar nada para esa tienda.
        }
    }

    // 3. Trabajar con la lista (ya sea completa o filtrada)
    if (filteredInvoices.length === 0) {
      return { 
        data: {
          dailyInvoicesCount: 0,
          totalItemsSold: 0,
          topProduct: '-',
          topPaymentMethod: '-',
        }
      };
    }
    
    const dailyInvoicesCount = filteredInvoices.length;

    const saleInvoiceSerials = filteredInvoices
      .filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03')
      .map(inv => inv.serie_correlativo);
      
    const creditNoteSerials = filteredInvoices
      .filter(inv => inv.tipo_comprobante === '07')
      .map(inv => inv.serie_correlativo);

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

    let topProduct = '-';
    if (saleInvoiceSerials.length > 0) {
        const { data: productSales, error: productSalesError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('descripcion_producto, cantidad')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (productSalesError) throw new Error(`Error al obtener venta de productos: ${productSalesError.message}`);

        if (productSales.length > 0) {
            const productCounts = productSales.reduce((acc, item) => {
                const productName = item.descripcion_producto || 'N/A';
                acc[productName] = (acc[productName] || 0) + (item.cantidad || 0);
                return acc;
            }, {} as { [key: string]: number });
            
            if(Object.keys(productCounts).length > 0) {
                topProduct = Object.entries(productCounts).sort(([, a], [, b]) => b - a)[0][0];
            }
        }
    }

    let topPaymentMethod = '-';
    if (saleInvoiceSerials.length > 0) {
        const { data: payments, error: paymentsError } = await supabase
            .from('DETALLE_PAGOS')
            .select('metodo_pago')
            .in('serie_correlativo_factura', saleInvoiceSerials);

        if (paymentsError) throw new Error(`Error al obtener pagos: ${paymentsError.message}`);

        if (payments.length > 0) {
            const paymentCounts = payments.reduce((acc, payment) => {
                const methodName = payment.metodo_pago || 'N/A';
                acc[methodName] = (acc[methodName] || 0) + 1;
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
        totalItemsSold: Math.max(0, totalItemsSold),
        topProduct,
        topPaymentMethod,
      }
    };

  } catch (error: any) {
    console.error('Error in getDashboardStats:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
