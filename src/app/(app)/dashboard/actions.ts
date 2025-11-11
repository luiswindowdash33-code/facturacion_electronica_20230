
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { formatInTimeZone } from 'date-fns-tz';

// Definimos la zona horaria de Perú
const TIME_ZONE = 'America/Lima';

// Función para obtener el inicio y fin del día en la zona horaria de Perú
const getPeruvianToday = () => {
    const now = new Date();
    const today = formatInTimeZone(now, TIME_ZONE, 'yyyy-MM-dd');
    const start = `${today}T00:00:00.000Z`;
    const end = `${today}T23:59:59.999Z`;
    return { start, end };
};


export async function getDashboardStats(tienda_id?: number) {
  try {
    const supabase = createSupabaseServerClient();
    const { start: todayStart, end: todayEnd } = getPeruvianToday();

    let orFilter = '';

    // Si se especifica una tienda (para Colaborador o Admin filtrando), construimos el filtro para ESA tienda
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
            
        if (branchError || !branch?.serie_prefijo) {
             console.error(`Error fetching branch prefix for tienda_id ${tienda_id}:`, branchError);
             // Si no hay prefijo, la consulta no devolverá nada para esta tienda.
             orFilter = 'serie_correlativo.eq.INVALID_SERIE'; 
        } else {
            const prefix = branch.serie_prefijo;
            orFilter = `serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`;
        }
    }
    // Si no se pasa tienda_id (Admin viendo "Todas"), no se aplica filtro de serie, trayendo todo.

    let query = supabase
      .from('FACTURACION_SUNAT')
      .select('id, serie_correlativo, tipo_comprobante, forma_pago, total')
      .gte('fecha_emision', todayStart)
      .lte('fecha_emision', todayEnd);

    // Aplicar el filtro de serie SOLO si fue construido
    if (orFilter) {
        query = query.or(orFilter);
    }
    
    const { data: allInvoices, error: invoicesError } = await query;
    
    if (invoicesError) {
      console.error('Error fetching invoices:', invoicesError);
      throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    }
    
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
    
    const dailyInvoicesCount = allInvoices.length;

    const saleInvoiceSerials = allInvoices
      .filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03')
      .map(inv => inv.serie_correlativo);
      
    const creditNoteSerials = allInvoices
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
