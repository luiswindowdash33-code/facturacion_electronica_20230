
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays } from 'date-fns';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    // CONSULTA CORREGIDA: Se obtienen los movimientos y luego los productos por separado.
    const { data: movements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('product_id, quantity, costo_unitario_al_momento, movement_type, related_invoice, created_at')
        .gte('created_at', startDate)
        .lte('created_at', endDate);

    if (movementsError) throw new Error(`Error al obtener movimientos: ${movementsError.message}`);

    const productIds = [...new Set(movements.map((m: any) => m.product_id).filter(Boolean))];
    let productsMap = new Map();
    if (productIds.length > 0) {
        const { data: productsData, error: productsError } = await supabase
            .from('products')
            .select('id, description, category')
            .in('id', productIds);
        if (productsError) throw new Error(`Error al obtener productos: ${productsError.message}`);
        productsMap = new Map(productsData.map((p: any) => [p.id, p]));
    }
    
    const movementsWithProducts = movements.map((m: any) => ({
        ...m,
        products: productsMap.get(m.product_id) || null
    }));
    
    const invoiceSerials = [...new Set(movements?.map((m:any) => m.related_invoice).filter(Boolean) as string[])];
    
    let allInvoiceItems: any[] = [];
    if (invoiceSerials.length > 0) {
        const { data: invoiceItems, error: invoiceItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('serie_correlativo_factura, total_linea, cantidad, descripcion_producto')
            .in('serie_correlativo_factura', invoiceSerials);

        if (invoiceItemsError) throw new Error(`Error al obtener detalles de facturas: ${invoiceItemsError.message}`);
        allInvoiceItems = invoiceItems;
    }
    
    const productAnalysis: { [key: number]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

    for (const movement of (movementsWithProducts || [])) {
        if (!movement.product_id || !movement.products) continue;
        const productId = movement.product_id;
        
        if (!productAnalysis[productId]) {
            productAnalysis[productId] = { 
                description: movement.products.description, 
                category: movement.products.category || 'Sin Categoría',
                totalSold: 0, 
                totalRevenue: 0, 
                totalCost: 0 
            };
        }

        const quantity = Math.abs(movement.quantity);
        const costAtTimeOfSale = movement.costo_unitario_al_momento || 0;
        const isSale = movement.movement_type === 'venta';
        const isReturn = movement.movement_type === 'devolucion';

        if (isSale || isReturn) {
            const sign = isSale ? 1 : -1;
            productAnalysis[productId].totalCost += sign * quantity * costAtTimeOfSale;
            productAnalysis[productId].totalSold += sign * quantity;
            
            const invoiceItem = allInvoiceItems.find(i => i.serie_correlativo_factura === movement.related_invoice && i.descripcion_producto === movement.products?.description);
            if (invoiceItem) {
                 productAnalysis[productId].totalRevenue += sign * invoiceItem.total_linea;
            }
        }
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    const totalSales = processedProducts.reduce((sum, p) => sum + p.totalRevenue, 0);
    const grossProfit = totalSales > 0 ? processedProducts.reduce((sum, p) => sum + p.grossProfit, 0) : 0;
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
    return {
        products: processedProducts,
        kpis: { totalSales, grossProfit, profitMargin },
        movements: movementsWithProducts,
        allInvoiceItems,
    };
}

function calculateComparison(current: number, previous: number): number {
    if (previous === 0) {
        return current > 0 ? 100.0 : 0; // If previous is 0, any increase is "infinite" but we show 100%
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
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
    dateInterval.forEach(day => {
        const formattedDay = format(day, 'yyyy-MM-dd');
        salesByDay[formattedDay] = { sales: 0, profit: 0 };
    });

    for (const movement of (currentPeriodData.movements || [])) {
        if(movement.movement_type === 'venta' || movement.movement_type === 'devolucion') {
            const day = format(new Date(movement.created_at), 'yyyy-MM-dd');
            if (salesByDay[day]) {
                const sign = movement.movement_type === 'venta' ? 1 : -1;
                const invoiceItem = currentPeriodData.allInvoiceItems.find(i => i.serie_correlativo_factura === movement.related_invoice && i.descripcion_producto === movement.products?.description);
                const saleAmount = (invoiceItem?.total_linea || 0) * sign;
                const costAmount = (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity) * sign;
                salesByDay[day].sales += saleAmount;
                salesByDay[day].profit += (saleAmount - costAmount);
            }
        }
    }
    const trendChartData = Object.entries(salesByDay).map(([date, values]) => ({
        fullDate: date,
        date: format(new Date(`${date}T00:00:00`), 'dd MMM'),
        Ventas: values.sales,
        Ganancia: values.profit
    }));
    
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
