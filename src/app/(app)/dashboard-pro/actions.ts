'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays, startOfYear, endOfYear, getYear, parseISO, startOfMonth, endOfMonth, eachMonthOfInterval, getMonth, addMonths } from 'date-fns';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }, tienda_id?: number) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    let invoicesQuery = supabase
        .from('FACTURACION SUNAT')
        .select('serie_correlativo, fecha_emision, subtotal, tipo_comprobante, doc_afectado')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate);

    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase.from('empresas').select('serie_prefijo').eq('id', tienda_id).single();
        if (branch?.serie_prefijo) {
            const prefix = branch.serie_prefijo;
            invoicesQuery = invoicesQuery.or(`serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`);
        } else {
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

    // --- CORRECCIÓN: Obtener detalles de producto y movimientos por separado ---
    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, descripcion_producto, total_linea, cantidad')
        .in('serie_correlativo_factura', salesInvoiceSerials);
    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);

    const productCodes = productDetails?.map(d => d.codigo_producto) || [];
    const { data: relatedProducts, error: relatedProductsError } = await supabase
        .from('products')
        .select('id, code, category')
        .in('code', productCodes);

    const relatedProductsMap = new Map(relatedProducts?.map(p => [p.code, p]));

    const { data: saleMovements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(id, code, description, category)')
        .in('related_invoice', salesInvoiceSerials)
        .eq('movement_type', 'venta');
    if (movementsError) throw new Error(`Error al obtener movimientos de venta: ${movementsError.message}`);
    // --- FIN CORRECCIÓN ---
    
    const invoiceDateMap = new Map(allInvoices.map(inv => [inv.serie_correlativo, inv.fecha_emision]));
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};
    
    const movementMap = new Map<string, any>();
    if (saleMovements) {
        for (const m of saleMovements) {
            if (m.product_id && m.related_invoice) {
                const key = `${m.related_invoice}-${m.product_id}`;
                movementMap.set(key, m);
            }
        }
    }
    
    if (productDetails) {
        for (const detail of productDetails) {
            const invoiceSerial = detail.serie_correlativo_factura;
            const lineRevenue = detail.total_linea || 0;
            
            const date = invoiceDateMap.get(invoiceSerial);
            if (!date) continue;

            const day = format(new Date(date), 'yyyy-MM-dd');
            if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
            salesByDay[day].sales += lineRevenue;
            
            let costOfGoodsSold = 0;
            // --- CORRECCIÓN: Buscar el movimiento por product_id y no por detail.products.id ---
            const relatedMovement = saleMovements.find(m => m.related_invoice === invoiceSerial && m.products?.code === detail.codigo_producto);
            const productCategory = relatedProductsMap.get(detail.codigo_producto)?.category;

            if (relatedMovement && relatedMovement.costo_unitario_al_momento != null) {
                costOfGoodsSold = (relatedMovement.costo_unitario_al_momento || 0) * Math.abs(detail.cantidad || 0);
                const profit = lineRevenue - costOfGoodsSold;
                salesByDay[day].profit += profit;
            }

            const analysisKey = detail.codigo_producto || `desc-${detail.descripcion_producto}`;
            if (!productAnalysis[analysisKey]) {
                 productAnalysis[analysisKey] = { 
                    description: detail.descripcion_producto || 'N/A', 
                    category: productCategory || 'Sin Categoría',
                    totalSold: 0, 
                    totalRevenue: 0, 
                    totalCost: 0 
                };
            }
            // --- FIN CORRECCIÓN ---
            productAnalysis[analysisKey].totalRevenue += lineRevenue;
            productAnalysis[analysisKey].totalCost += costOfGoodsSold;
            productAnalysis[analysisKey].totalSold += Math.abs(detail.cantidad || 0);
        }
    }
    
    for (const nc of creditNotes || []) {
        const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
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
    if (previous < 0 && current < 0) {
        return ((current - previous) / Math.abs(previous)) * 100;
    }
    return ((current - previous) / Math.abs(previous)) * 100;
}


export async function getDashboardData(dateRange: { from: Date; to: Date }, periodType: string, topN: number = 5, lowStockN: number = 5, noMovementN: number = 5, tienda_id?: number) {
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
        
        let trendChartData;

        if (periodType === 'monthly') {
            const monthlyData: { [key: number]: { Ventas: number; Ganancia: number } } = {};
            Object.entries(currentPeriodData.salesByDay).forEach(([day, data]) => {
                const month = getMonth(parseISO(day));
                if (!monthlyData[month]) {
                    monthlyData[month] = { Ventas: 0, Ganancia: 0 };
                }
                monthlyData[month].Ventas += data.sales;
                monthlyData[month].Ganancia += data.profit;
            });
            const monthInterval = eachMonthOfInterval({ start: startOfYear(new Date()), end: endOfYear(new Date()) });
            trendChartData = monthInterval.map(month => {
                const monthIndex = getMonth(month);
                const data = monthlyData[monthIndex] || { Ventas: 0, Ganancia: 0 };
                return {
                    date: format(month, 'MMM'),
                    Ventas: data.Ventas,
                    Ganancia: data.Ganancia,
                };
            });
        } else if (periodType === 'yearly') {
            const yearlyData: { [key: number]: { Ventas: number; Ganancia: number } } = {};
            Object.entries(currentPeriodData.salesByDay).forEach(([day, data]) => {
                const year = getYear(parseISO(day));
                if (!yearlyData[year]) {
                    yearlyData[year] = { Ventas: 0, Ganancia: 0 };
                }
                yearlyData[year].Ventas += data.sales;
                yearlyData[year].Ganancia += data.profit;
            });
            trendChartData = Object.entries(yearlyData).map(([year, data]) => ({
                date: year,
                Ventas: data.Ventas,
                Ganancia: data.Ganancia,
            }));
        } else { // Daily
            const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
            trendChartData = dateInterval.map(day => {
                const formattedDay = format(day, 'yyyy-MM-dd');
                const dayData = currentPeriodData.salesByDay[formattedDay];
                return {
                    fullDate: formattedDay,
                    date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM'),
                    Ventas: dayData ? dayData.sales : 0,
                    Ganancia: dayData ? dayData.profit : 0
                };
            });
        }
        
        const salesByCategory: { [key: string]: number } = {};
        currentPeriodData.products.forEach(p => {
            const category = p.category || 'Sin Categoría';
            salesByCategory[category] = (salesByCategory[category] || 0) + p.totalRevenue;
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
            .filter(p => p.stock !== null && p.stock > 0)
            .sort((a, b) => (a.stock || 0) - (b.stock || 0))
            .slice(0, lowStockN)
            .map(p => ({ name: p.description, Stock: p.stock }));

        const thirtyDaysAgo = subDays(new Date(), 30).toISOString();
        let movementsQuery = supabase.from('inventory_movements').select('product_id').gte('created_at', thirtyDaysAgo);
        if(tienda_id) {
            movementsQuery = movementsQuery.eq('tienda_id', tienda_id);
        }
        const { data: recentMovements, error: recentMovementsError } = await movementsQuery;
        
        if (recentMovementsError) throw new Error(`Error al obtener movimientos recientes: ${recentMoveentsError.message}`);
        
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
