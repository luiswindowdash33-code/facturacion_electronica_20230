
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

const TIME_ZONE = 'America/Lima';

const getPeruvianTodayRange = () => {
    const now = new Date();
    const zonedNow = new Date(now.toLocaleString('en-US', { timeZone: TIME_ZONE }));
    
    const start = startOfDay(zonedNow);
    const end = endOfDay(zonedNow);

    return { start, end };
};

export async function getRecentInvoices(branchPrefix?: string) {
    const supabase = createSupabaseServerClient();
    try {
        let query = supabase
          .from('FACTURACION_SUNAT')
          .select('id, fecha_emision, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante')
          .order('fecha_emision', { ascending: false })
          .limit(10);
        
        if (branchPrefix) {
            const facturaPrefix = `F${branchPrefix}`;
            const boletaPrefix = `B${branchPrefix}`;
            const ncFacturaPrefix = `FF${branchPrefix}`;
            const ncBoletaPrefix = `BB${branchPrefix}`;
            query = query.or(`serie_correlativo.ilike.${facturaPrefix}%,serie_correlativo.ilike.${boletaPrefix}%,serie_correlativo.ilike.${ncFacturaPrefix}%,serie_correlativo.ilike.${ncBoletaPrefix}%`);
        }

        const { data, error } = await query;
        if (error) throw error;
        return { data };
    } catch (e: any) {
        console.error('Error en getRecentInvoices:', e.message);
        return { error: `Error de Conexión: ${e.message}` };
    }
}


export async function getDashboardStats(tienda_id?: number) {
  try {
    const supabase = createSupabaseServerClient();
    const { start: todayStart, end: todayEnd } = getPeruvianTodayRange();
    
    let query = supabase
      .from('FACTURACION_SUNAT')
      .select('id, serie_correlativo, tipo_comprobante, forma_pago, total, sunat_success, doc_afectado')
      .gte('fecha_emision', todayStart.toISOString())
      .lte('fecha_emision', todayEnd.toISOString())
      .not('serie_correlativo', 'is', null) 
      .not('serie_correlativo', 'eq', '');   

    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase
            .from('empresas')
            .select('serie_prefijo')
            .eq('id', tienda_id)
            .single();
            
        if (branchError || !branch?.serie_prefijo) {
             console.error(`Error fetching branch prefix for tienda_id ${tienda_id}:`, branchError);
             query = query.eq('serie_correlativo', 'INVALID_SERIE'); 
        } else {
            const prefix = branch.serie_prefijo;
            const orFilter = `serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`;
            query = query.or(orFilter);
        }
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

    const validInvoiceSerials = allInvoices.map(inv => inv.serie_correlativo);
      
    // Lógica simplificada y corregida para el total de productos vendidos
    let totalItemsSold = 0;
    if (validInvoiceSerials.length > 0) {
        const { data: saleItems, error: saleItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', validInvoiceSerials);

        if (saleItemsError) throw new Error(`Error al obtener ítems de venta: ${saleItemsError.message}`);

        // La suma directa de la columna 'cantidad' (que tiene negativos para devoluciones) nos da el neto.
        totalItemsSold = saleItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
    }
    

    // Lógica para el producto más vendido (solo considera ventas, no devoluciones)
    const saleInvoiceSerials = allInvoices
      .filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03')
      .map(inv => inv.serie_correlativo);
      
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
        totalItemsSold: Math.round(totalItemsSold), // Redondear por si acaso
        topProduct,
        topPaymentMethod,
      }
    };

  } catch (error: any) {
    console.error('Error in getDashboardStats:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
