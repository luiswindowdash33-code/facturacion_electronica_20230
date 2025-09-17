
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval } from 'date-fns';

export async function getDashboardData(dateRange: { from: Date; to: Date }) {
    const supabase = createSupabaseServerClient();
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    // --- 1. DATOS DEL PERIODO ACTUAL ---
    const { data: movements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('product_id, quantity, costo_unitario_al_momento, movement_type, related_invoice, created_at, products(description, category)')
        .gte('created_at', startDate)
        .lte('created_at', endDate);

    if (movementsError) throw new Error(`Error al obtener movimientos: ${movementsError.message}`);

    const invoiceSerials = [...new Set(movements?.map(m => m.related_invoice).filter(Boolean) as string[])];
    
    let allInvoiceItems: any[] = [];
    if (invoiceSerials.length > 0) {
        const { data: invoiceItems, error: invoiceItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('serie_correlativo_factura, total_linea, cantidad')
            .in('serie_correlativo_factura', invoiceSerials);

        if (invoiceItemsError) throw new Error(`Error al obtener detalles de facturas: ${invoiceItemsError.message}`);
        allInvoiceItems = invoiceItems;
    }
    
    // -- Lógica de cálculo --
    const productAnalysis: { [key: number]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

    for (const movement of (movements || [])) {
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

        if (movement.movement_type === 'venta') {
            productAnalysis[productId].totalCost += quantity * costAtTimeOfSale;
            productAnalysis[productId].totalSold += quantity;
            
            const invoiceItem = allInvoiceItems.find(i => i.serie_correlativo_factura === movement.related_invoice);
            if (invoiceItem) {
                 productAnalysis[productId].totalRevenue += invoiceItem.total_linea;
            }

        } else if (movement.movement_type === 'devolucion') {
            productAnalysis[productId].totalCost -= quantity * costAtTimeOfSale;
            productAnalysis[productId].totalSold -= quantity;

            const invoiceItem = allInvoiceItems.find(i => i.serie_correlativo_factura === movement.related_invoice);
            if (invoiceItem) {
                 productAnalysis[productId].totalRevenue -= invoiceItem.total_linea;
            }
        }
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    // --- 2. KPIS ---
    const totalSales = processedProducts.reduce((sum, p) => sum + p.totalRevenue, 0);
    const cogs = processedProducts.reduce((sum, p) => sum + p.totalCost, 0);
    const grossProfit = totalSales - cogs;
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
    // --- 3. GRÁFICOS DE TENDENCIA (VENTAS Y GANANCIAS) ---
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
    dateInterval.forEach(day => {
        const formattedDay = format(day, 'yyyy-MM-dd');
        salesByDay[formattedDay] = { sales: 0, profit: 0 };
    });

    for (const movement of (movements || [])) {
        if(movement.movement_type === 'venta') {
            const day = format(new Date(movement.created_at), 'yyyy-MM-dd');
            if (salesByDay[day]) {
                const invoiceItem = allInvoiceItems.find(i => i.serie_correlativo_factura === movement.related_invoice);
                const saleAmount = invoiceItem?.total_linea || 0;
                const costAmount = (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity);
                salesByDay[day].sales += saleAmount;
                salesByDay[day].profit += (saleAmount - costAmount);
            }
        }
    }
    const trendChartData = Object.entries(salesByDay).map(([date, values]) => ({
        fullDate: date,
        date: format(new Date(date), 'dd MMM'),
        Ventas: values.sales,
        Ganancia: values.profit
    }));
    
    // --- 4. GRÁFICOS DE DESGLOSE ---
    const salesByCategory: { [key: string]: number } = {};
    processedProducts.forEach(p => {
        salesByCategory[p.category] = (salesByCategory[p.category] || 0) + p.totalRevenue;
    });
    const categoryChartData = Object.entries(salesByCategory)
        .map(([name, value]) => ({ name, value }))
        .sort((a,b) => b.value - a.value)
        .slice(0, 5);

    const mostProfitableProducts = [...processedProducts]
        .sort((a, b) => b.grossProfit - a.grossProfit)
        .slice(0, 5)
        .filter(p => p.grossProfit > 0)
        .map(p => ({ name: p.description, Ganancia: p.grossProfit }));

    return { 
        kpis: { totalSales, cogs, grossProfit, profitMargin },
        charts: {
            trend: trendChartData,
            byCategory: categoryChartData,
            mostProfitable: mostProfitableProducts,
        }
    };
}
