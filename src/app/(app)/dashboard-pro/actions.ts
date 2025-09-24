
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays } from 'date-fns';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }, tienda_id?: number) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    // 1. Obtener todas las facturas y boletas de venta (excluir notas de crédito por ahora)
    let salesInvoicesQuery = supabase
        .from('FACTURACION SUNAT')
        .select('serie_correlativo, fecha_emision, subtotal, tipo_comprobante, doc_afectado')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate)
        .in('tipo_comprobante', ['01', '03']); // Solo facturas y boletas

    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase.from('empresas').select('serie_prefijo').eq('id', tienda_id).single();
        if (branch?.serie_prefijo) {
            salesInvoicesQuery = salesInvoicesQuery.or(`serie_correlativo.ilike.F${branch.serie_prefijo}%,serie_correlativo.ilike.B${branch.serie_prefijo}%`);
        }
    }
    
    const { data: salesInvoices, error: salesInvoicesError } = await salesInvoicesQuery;
    if (salesInvoicesError) throw new Error(`Error al obtener comprobantes de venta: ${salesInvoicesError.message}`);

    // Si no hay ventas, no hay nada que procesar.
    if (!salesInvoices || salesInvoices.length === 0) {
        return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {} };
    }

    const salesInvoiceSerials = salesInvoices.map((inv: any) => inv.serie_correlativo);

    // 2. Obtener los costos históricos de los productos vendidos desde el Kardex
    const { data: saleMovements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(code, description, category)')
        .in('related_invoice', salesInvoiceSerials)
        .eq('movement_type', 'venta');

    if (movementsError) throw new Error(`Error al obtener movimientos de venta: ${movementsError.message}`);
    
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

    const invoiceMap = new Map(salesInvoices.map((inv: any) => [inv.serie_correlativo, inv]));

    // 3. Unir toda la información para calcular la ganancia por producto y por día
    for (const movement of saleMovements || []) {
        if (!movement.products) continue; // Si no hay info del producto, saltar

        const invoice = invoiceMap.get(movement.related_invoice);
        if (!invoice) continue;

        const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        const productId = movement.product_id;
        const productInfo = movement.products;

        if (!productAnalysis[productId]) {
            productAnalysis[productId] = { 
                description: productInfo.description || 'N/A', 
                category: productInfo.category || 'Sin Categoría',
                totalSold: 0, 
                totalRevenue: 0, 
                totalCost: 0 
            };
        }
        
        const costOfGoodsSold = (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity);
        // El ingreso por línea lo recalculamos para asegurar consistencia
        const revenue = costOfGoodsSold > 0 ? (costOfGoodsSold / (1 - 0.18)) - costOfGoodsSold : 0; // Aproximación, idealmente obtenerlo de detalle_productos
        
        // Aquí necesitamos el subtotal de la línea de producto. Lo aproximaremos basado en el costo si no está disponible
        // Esta es una limitación que podemos mejorar luego. Por ahora, asumimos que el precio de venta es consistente.
        const { data: productDetail, error: detailError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('total_linea')
            .eq('serie_correlativo_factura', movement.related_invoice)
            .eq('codigo_producto', productInfo.code)
            .single();
        
        const lineRevenue = detailError ? 0 : productDetail.total_linea;

        productAnalysis[productId].totalRevenue += lineRevenue;
        productAnalysis[productId].totalCost += costOfGoodsSold;
        productAnalysis[productId].totalSold += Math.abs(movement.quantity);
        
        salesByDay[day].sales += lineRevenue;
        salesByDay[day].profit += (lineRevenue - costOfGoodsSold);
    }
    
    // 4. Procesar Notas de Crédito
    let creditNotesQuery = supabase
        .from('FACTURACION SUNAT')
        .select('serie_correlativo, fecha_emision, subtotal, doc_afectado')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate)
        .eq('tipo_comprobante', '07');
    
    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase.from('empresas').select('serie_prefijo').eq('id', tienda_id).single();
        if (branch?.serie_prefijo) {
            creditNotesQuery = creditNotesQuery.or(`serie_correlativo.ilike.FF${branch.serie_prefijo}%,serie_correlativo.ilike.BB${branch.serie_prefijo}%`);
        }
    }

    const { data: creditNotes, error: ncError } = await creditNotesQuery;
    if (ncError) throw new Error(`Error al obtener notas de crédito: ${ncError.message}`);

    for (const nc of creditNotes || []) {
        const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        // Obtener costo de la devolución
        const { data: ncMovements, error: ncMovementsError } = await supabase
            .from('inventory_movements')
            .select('costo_unitario_al_momento, quantity')
            .eq('related_invoice', nc.serie_correlativo)
            .eq('movement_type', 'devolucion');

        let costOfReturn = 0;
        if (!ncMovementsError && ncMovements) {
            costOfReturn = ncMovements.reduce((sum, mov) => sum + (mov.costo_unitario_al_momento || 0) * mov.quantity, 0);
        }
        
        salesByDay[day].sales -= nc.subtotal;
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
    return ((current - previous) / Math.abs(previous)) * 100;
}


export async function getDashboardData(dateRange: { from: Date; to: Date }, topN: number = 5, lowStockN: number = 5, noMovementN: number = 5) {
    const supabase = createSupabaseServerClient();
    
    try {
        // --- 1. DATOS DEL PERIODO ACTUAL ---
        const currentPeriodData = await fetchAndProcessData(supabase, dateRange);

        // --- 2. DATOS DEL PERIODO ANTERIOR PARA COMPARACIÓN ---
        const daysDifference = differenceInDays(dateRange.to, dateRange.from) + 1;
        const previousDateRange = {
            from: subDays(dateRange.from, daysDifference),
            to: subDays(dateRange.to, daysDifference),
        };
        const previousPeriodData = await fetchAndProcessData(supabase, previousDateRange);
        
        // --- 3. KPIS DE VENTAS CON COMPARACIÓN ---
        const kpis = {
            totalSales: currentPeriodData.kpis.totalSales,
            grossProfit: currentPeriodData.kpis.grossProfit,
            profitMargin: currentPeriodData.kpis.profitMargin,
            totalSales_comparison: calculateComparison(currentPeriodData.kpis.totalSales, previousPeriodData.kpis.totalSales),
            grossProfit_comparison: calculateComparison(currentPeriodData.kpis.grossProfit, previousPeriodData.kpis.grossProfit),
            profitMargin_comparison: currentPeriodData.kpis.profitMargin - previousPeriodData.kpis.profitMargin,
        };
        
        // --- 4. GRÁFICOS DE TENDENCIA (VENTAS Y GANANCIAS) ---
        const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
        const trendChartData = dateInterval.map(day => {
            const formattedDay = format(day, 'yyyy-MM-dd');
            const dayData = currentPeriodData.salesByDay[formattedDay] || { sales: 0, profit: 0 };
            return {
                fullDate: formattedDay,
                date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM'),
                Ventas: dayData.sales,
                Ganancia: dayData.profit
            };
        });
        
        // --- 5. GRÁFICOS DE DESGLOSE DE VENTAS ---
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

        // --- 6. DATOS DE INVENTARIO ---
        const { data: allProducts, error: productsError } = await supabase.from('products').select('id, description, stock, costo_unitario');
        if (productsError) throw new Error(`Error al obtener productos: ${productsError.message}`);

        const inventoryValue = allProducts.reduce((sum, p) => sum + (p.stock || 0) * (p.costo_unitario || 0), 0);

        const lowStockProducts = allProducts
            .filter(p => p.stock !== null && p.stock <= 5 && p.stock > 0)
            .sort((a, b) => (a.stock || 0) - (b.stock || 0))
            .slice(0, lowStockN)
            .map(p => ({ name: p.description, Stock: p.stock }));

        const thirtyDaysAgo = subDays(new Date(), 30).toISOString();
        const { data: recentMovements, error: recentMovementsError } = await supabase
            .from('inventory_movements')
            .select('product_id')
            .gte('created_at', thirtyDaysAgo);
        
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
        // Propagate the error to be handled by the client component
        throw error;
    }
}
