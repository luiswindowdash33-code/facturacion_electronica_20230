
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfToday, endOfToday } from 'date-fns';

export async function getDashboardStats(tienda_id?: number) {
  try {
    const supabase = createSupabaseServerClient();
    const todayStart = startOfToday().toISOString();
    const todayEnd = endOfToday().toISOString();

    let invoicesQuery = supabase
      .from('FACTURACION_SUNAT')
      .select('serie_correlativo, tipo_comprobante')
      .gte('fecha_emision', todayStart)
      .lte('fecha_emision', todayEnd);
      
    // Si se provee un tienda_id (es decir, NO es el caso de "Todas las tiendas" para el admin),
    // debemos filtrar por el prefijo de esa tienda.
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
            
        if (branchError || !branch?.serie_prefijo) {
             // Si hay un error o no se encuentra la tienda, usamos un prefijo imposible para no devolver datos.
             // Esto es intencional para evitar mostrar datos incorrectos.
            invoicesQuery = invoicesQuery.ilike('serie_correlativo', '____%'); // Prefijo que no coincide con nada
        } else {
            const prefix = branch.serie_prefijo;
            // Construir el filtro OR para todas las series de esta sucursal
            const orFilter = `serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`;
            invoicesQuery = invoicesQuery.or(orFilter);
        }
    }
    // Si NO se provee tienda_id (caso "Todas las tiendas" para admin), no se aplica ningún filtro de prefijo,
    // por lo que la consulta traerá los comprobantes de todas las tiendas.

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
      .filter(inv => inv.tipo_comprobante !== '07') // Excluye notas de crédito
      .map(inv => inv.serie_correlativo);
      
    const creditNoteSerials = allInvoices
      .filter(inv => inv.tipo_comprobante === '07') // Solo notas de crédito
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
                const productName = item.descripcion_producto || 'N/A';
                acc[productName] = (acc[productName] || 0) + item.cantidad;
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
        totalItemsSold: Math.max(0, totalItemsSold), // Asegurar que no sea negativo
        topProduct,
        topPaymentMethod,
      }
    };

  } catch (error: any) {
    console.error('Error in getDashboardStats:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
