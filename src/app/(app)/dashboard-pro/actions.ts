
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays } from 'date-fns';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    // 1. Obtener todos los comprobantes (fuente principal para ventas)
    const { data: invoices, error: invoicesError } = await supabase
        .from('FACTURACION SUNAT')
        .select('serie_correlativo, fecha_emision, tipo_comprobante, subtotal, total')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate);
    
    if (invoicesError) throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);
    
    if (!invoices || invoices.length === 0) {
        return {
            products: [],
            kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 },
            salesByDay: {},
        };
    }

    // 2. Calcular Ventas Totales directamente de los comprobantes (usando subtotal para no incluir IGV)
    const totalSalesFromInvoices = invoices.reduce((acc: number, inv: any) => {
        const sign = inv.tipo_comprobante === '07' ? -1 : 1;
        return acc + (inv.subtotal || 0) * sign;
    }, 0);

    const invoiceSerials = invoices.map((inv: any) => inv.serie_correlativo);
    
    // 3. Obtener el detalle de todos los productos vendidos en esas facturas
    const { data: allInvoiceItems, error: invoiceItemsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, total_linea, cantidad, descripcion_producto, codigo_producto')
        .in('serie_correlativo_factura', invoiceSerials);

    if (invoiceItemsError) throw new Error(`Error al obtener detalles de facturas: ${invoiceItemsError.message}`);

    // 4. Obtener los movimientos del kardex para encontrar los costos
    const { data: allMovements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('related_invoice, product_id, costo_unitario_al_momento, quantity')
        .in('related_invoice', invoiceSerials)
        .or('movement_type.eq.venta,movement_type.eq.devolucion');

    if (movementsError) throw new Error(`Error al obtener movimientos de inventario: ${movementsError.message}`);

    // 5. Obtener información de los productos para categorización
    const productCodes = allInvoiceItems ? [...new Set(allInvoiceItems.map((i: any) => i.codigo_producto).filter(Boolean))] : [];
    let productMap = new Map();
    if (productCodes.length > 0) {
        const { data: productsData, error: productsError } = await supabase
            .from('products')
            .select('id, code, description, category')
            .in('code', productCodes);
        if (productsError) throw new Error(`Error al obtener productos: ${productsError.message}`);
        productMap = new Map(productsData.map((p: any) => [p.code, p]));
    }
    
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const invoiceMap = new Map(invoices.map((inv: any) => [inv.serie_correlativo, inv]));

    // 6. Unir toda la información para calcular la ganancia por producto
    for (const item of allInvoiceItems || []) {
        const invoice = invoiceMap.get(item.serie_correlativo_factura);
        if (!invoice) continue;

        const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        const isCreditNote = invoice.tipo_comprobante === '07';
        const sign = isCreditNote ? -1 : 1;
        
        const productInfo = productMap.get(item.codigo_producto);
        if (!productInfo) continue;
        
        // Encontrar el movimiento de kardex para este item específico
        const movement = (allMovements || []).find((m: any) => m.related_invoice === invoice.serie_correlativo && m.product_id === productInfo.id);
        
        const productId = productInfo.id;
        if (!productAnalysis[productId]) {
            productAnalysis[productId] = { 
                description: productInfo.description, 
                category: productInfo.category || 'Sin Categoría',
                totalSold: 0, 
                totalRevenue: 0, 
                totalCost: 0 
            };
        }

        const revenue = item.total_linea || 0; // Ingreso (sin IGV) de la línea del producto
        const costOfGoodsSold = movement ? (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity) : 0;
        const profit = revenue - costOfGoodsSold;
        
        productAnalysis[productId].totalRevenue += revenue * sign;
        productAnalysis[productId].totalCost += costOfGoodsSold * sign;
        productAnalysis[productId].totalSold += item.cantidad * sign;

        salesByDay[day].sales += revenue * sign;
        salesByDay[day].profit += profit * sign;
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    // Sumar las ganancias de todos los productos para obtener la Ganancia Bruta total
    const grossProfit = processedProducts.reduce((sum, p) => sum + p.grossProfit, 0);
    const profitMargin = totalSalesFromInvoices > 0 ? (grossProfit / totalSalesFromInvoices) * 100 : 0;
    
    return {
        products: processedProducts,
        kpis: { totalSales: totalSalesFromInvoices, grossProfit, profitMargin },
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
}
