
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays } from 'date-fns';

// =================================================================================
// VERSIÓN CORREGIDA Y ROBUSTA
// =================================================================================
async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }, tienda_id?: number) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    let invoicesQuery = supabase
        .from('FACTURACION SUNAT')
        .select('serie_correlativo, fecha_emision, subtotal, tipo_comprobante, doc_afectado')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate);

    // Aplicar filtro de tienda si se proporciona
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase.from('empresas').select('serie_prefijo').eq('id', tienda_id).single();
        if (branch?.serie_prefijo) {
            const prefix = branch.serie_prefijo;
            invoicesQuery = invoicesQuery.or(`serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`);
        } else {
             // Si la tienda no tiene prefijo o no se encuentra, no se devolverán datos.
             return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {} };
        }
    }
    
    const { data: allInvoices, error: invoicesError } = await invoicesQuery;
    if (invoicesError) throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);

    if (!allInvoices || allInvoices.length === 0) {
        return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {} };
    }

    const salesInvoices = allInvoices.filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03');
    const creditNotes = allInvoices.filter(inv => inv.tipo_comprobante === '07');
    const salesInvoiceSerials = salesInvoices.map(inv => inv.serie_correlativo);

    if (salesInvoiceSerials.length === 0 && creditNotes.length === 0) {
         return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {} };
    }

    // Traer todos los detalles y movimientos en consultas masivas
    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, descripcion_producto, total_linea, cantidad')
        .in('serie_correlativo_factura', salesInvoiceSerials);
    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);

    const { data: saleMovements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(id, code, description, category)')
        .in('related_invoice', salesInvoiceSerials)
        .eq('movement_type', 'venta');
    if (movementsError) throw new Error(`Error al obtener movimientos de venta: ${movementsError.message}`);
    
    // Preparar mapas para uniones rápidas
    const invoiceDateMap = new Map(allInvoices.map(inv => [inv.serie_correlativo, inv.fecha_emision]));
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};
    
    // Usar un Map con clave compuesta para una unión 100% segura
    const movementMap = new Map<string, any>();
    if (saleMovements) {
        for (const m of saleMovements) {
            // La clave de unión robusta es el N° de Factura + el ID de producto
            if (m.product_id && m.related_invoice) {
                const key = `${m.related_invoice}-${m.product_id}`;
                movementMap.set(key, m);
            }
        }
    }
    
    // Procesar las ventas
    if (productDetails) {
        for (const detail of productDetails) {
            const invoiceSerial = detail.serie_correlativo_factura;
            const lineRevenue = detail.total_linea || 0;

            // Encontrar el producto_id basado en el código para construir la clave del mapa
            const movementProductInfo = saleMovements?.find(m => m.related_invoice === invoiceSerial && m.products?.code === detail.codigo_producto);
            if (!movementProductInfo || !movementProductInfo.product_id) continue;
            
            const movement = movementMap.get(`${invoiceSerial}-${movementProductInfo.product_id}`);
            if (!movement) continue; // Si no hay movimiento de costo, no podemos calcular ganancia.

            const date = invoiceDateMap.get(invoiceSerial);
            if (!date) continue;
            
            const day = format(new Date(date), 'yyyy-MM-dd');
            if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };

            salesByDay[day].sales += lineRevenue;
            
            let costOfGoodsSold = 0;
            // El costo es el costo guardado en el momento de la venta multiplicado por la cantidad vendida
            if (movement.costo_unitario_al_momento) {
                // La cantidad en el movimiento de venta es negativa, usamos Math.abs
                costOfGoodsSold = (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity || 0);
                const profit = lineRevenue - costOfGoodsSold;
                salesByDay[day].profit += profit;
            }

            const productId = movement.product_id.toString();
            if (!productAnalysis[productId]) {
                 productAnalysis[productId] = { 
                    description: movement.products?.description || detail.descripcion_producto || 'N/A', 
                    category: movement.products?.category || 'Sin Categoría',
                    totalSold: 0, 
                    totalRevenue: 0, 
                    totalCost: 0 
                };
            }
            productAnalysis[productId].totalRevenue += lineRevenue;
            productAnalysis[productId].totalCost += costOfGoodsSold;
            productAnalysis[productId].totalSold += Math.abs(movement.quantity || detail.cantidad || 0);
        }
    }
    
    // Procesar las notas de crédito (devoluciones)
    for (const nc of creditNotes || []) {
        const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        // Buscamos el costo de la mercadería devuelta
        const { data: ncMovements, error: ncMovementsError } = await supabase
            .from('inventory_movements')
            .select('costo_unitario_al_momento, quantity')
            .eq('related_invoice', nc.serie_correlativo)
            .eq('movement_type', 'devolucion');

        let costOfReturn = 0;
        if (!ncMovementsError && ncMovements) {
            // El costo de la devolución es la suma de los costos de los productos devueltos
            costOfReturn = ncMovements.reduce((sum, mov) => sum + (mov.costo_unitario_al_momento || 0) * mov.quantity, 0);
        }
        
        // Restamos el subtotal de la nota de crédito de las ventas del día
        salesByDay[day].sales -= nc.subtotal;
        // Restamos la ganancia perdida (ingreso que se anula - costo que se recupera)
        salesByDay[day].profit -= (nc.subtotal - costOfReturn);
    }

    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    const totalSales = Object.values(salesByDay).reduce((sum, day) => sum + day.sales, 0);
    const grossProfit = Object.values(salesByDay).reduce((sum, day) => sum + day.profit, 0);
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
    return {
        products: processedProducts,
        kpis: { totalSales, grossProfit, profitMargin },
        salesByDay,
    };
}


function calculateComparison(current: number, previous: number): number {
    if (previous === 0) {
        return current > 0 ? 100.0 : 0;
    }
    if (current === 0 && previous < 0) {
        return 100.0;
    }
    if (previous < 0 && current < 0) {
        return ((current - previous) / Math.abs(previous)) * 100;
    }
    return ((current - previous) / Math.abs(previous)) * 100;
}


export async function getDashboardData(dateRange: { from: Date; to: Date }, topN: number = 5, lowStockN: number = 5, noMovementN: number = 5, tienda_id?: number) {
    const supabase = createSupabaseServerClient();
    
    try {
        const currentPeriodData = await fetchAndProcessData(supabase, dateRange, tienda_id);

        const daysDifference = differenceInDays(dateRange.to, dateRange.from) + 1;
        const previousDateRange = {
            from: subDays(dateRange.from, daysDifference),
            to: subDays(dateRange.to, daysDifference),
        };
        const previousPeriodData = await fetchAndProcessData(supabase, previousDateRange, tienda_id);
        
        const kpis = {
            totalSales: currentPeriodData.kpis.totalSales,
            grossProfit: currentPeriodData.kpis.grossProfit,
            profitMargin: currentPeriodData.kpis.profitMargin,
            totalSales_comparison: calculateComparison(currentPeriodData.kpis.totalSales, previousPeriodData.kpis.totalSales),
            grossProfit_comparison: calculateComparison(currentPeriodData.kpis.grossProfit, previousPeriodData.kpis.grossProfit),
            profitMargin_comparison: currentPeriodData.kpis.profitMargin - previousPeriodData.kpis.profitMargin,
        };
        
        // CREACIÓN CORRECTA DE LOS DATOS PARA EL GRÁFICO
        const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        const trendChartData = dateInterval.map(day => {
            const formattedDay = format(day, 'yyyy-MM-dd');
            const dayData = currentPeriodData.salesByDay[formattedDay];
            return {
                fullDate: formattedDay,
                date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM'), // Usar un formato consistente
                Ventas: dayData ? dayData.sales : null, // Usar null para los días sin ventas
                Ganancia: dayData ? dayData.profit : null // Usar null para los días sin ganancias
            };
        });
        
        const salesByCategory: { [key: string]: number } = {};
        currentPeriodData.products.forEach(p => {
            salesByCategory[p.category] = (salesByCategory[p.category] || 0) + p.totalRevenue;
        });
        const categoryChartData = Object.entries(salesByCategory)
            .map(([name, value]) => ({ name, value }))
            .sort((a,b) => b.value - a.value)
            .slice(0, 5);

        const mostProfitableProducts = [...currentPeriodData.products]
            .sort((a, b) => b.grossProfit - a.grossProfit)
            .slice(0, topN)
            .filter(p => p.grossProfit > 0)
            .map(p => ({ name: p.description, Ganancia: p.grossProfit }));

        let productsQuery = supabase.from('products').select('id, description, stock, costo_unitario');
        if (tienda_id) {
            productsQuery = productsQuery.eq('tienda_id', tienda_id);
        }
        const { data: allProducts, error: productsError } = await productsQuery;
        if (productsError) throw new Error(`Error al obtener productos: ${productsError.message}`);

        const inventoryValue = allProducts.reduce((sum, p) => sum + (p.stock || 0) * (p.costo_unitario || 0), 0);

        const lowStockProducts = allProducts
            .filter(p => p.stock !== null && p.stock <= 5 && p.stock > 0)
            .sort((a, b) => (a.stock || 0) - (b.stock || 0))
            .slice(0, lowStockN)
            .map(p => ({ name: p.description, Stock: p.stock }));

        const thirtyDaysAgo = subDays(new Date(), 30).toISOString();
        let movementsQuery = supabase.from('inventory_movements').select('product_id').gte('created_at', thirtyDaysAgo);
        if(tienda_id) {
            movementsQuery = movementsQuery.eq('tienda_id', tienda_id);
        }
        const { data: recentMovements, error: recentMovementsError } = await movementsQuery;
        
        if (recentMovementsError) throw new Error(`Error al obtener movimientos recientes: ${recentMovementsError.message}`);
        
        const movedProductIds = new Set(recentMovements.map(m => m.product_id));
        const noMovementProducts = allProducts
            .filter(p => !movedProductIds.has(p.id) && (p.stock || 0) > 0)
            .slice(0, noMovementN)
            .map(p => ({ name: p.description, value: p.stock }));
            
        return { 
            kpis: { ...kpis, inventoryValue },
            charts: {
                trend: trendChartData,
                byCategory: categoryChartData,
                mostProfitable: mostProfitableProducts,
                lowStock: lowStockProducts,
                noMovement: noMovementProducts,
            }
        };
    } catch(error: any) {
        console.error("Error in getDashboardData:", error);
        throw error;
    }
}

    