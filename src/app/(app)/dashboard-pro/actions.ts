
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays } from 'date-fns';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }, tienda_id?: number) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    // =================================================================================
    // PASO 1: OBTENER TODAS LAS FACTURAS Y NOTAS DE CRÉDITO DEL PERÍODO Y TIENDA
    // =================================================================================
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

    // Separamos ventas de notas de crédito
    const salesInvoices = allInvoices.filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03');
    const creditNotes = allInvoices.filter(inv => inv.tipo_comprobante === '07');

    const salesInvoiceSerials = salesInvoices.map(inv => inv.serie_correlativo);

    if (salesInvoiceSerials.length === 0 && creditNotes.length === 0) {
         return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {} };
    }

    // =================================================================================
    // PASO 2: OBTENER TODOS LOS DETALLES Y COSTOS EN CONSULTAS MASIVAS
    // =================================================================================
    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, total_linea, cantidad')
        .in('serie_correlativo_factura', salesInvoiceSerials);
    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);

    const { data: saleMovements, error: movementsError } = await supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, products(id, code, description, category)')
        .in('related_invoice', salesInvoiceSerials)
        .eq('movement_type', 'venta');
    if (movementsError) throw new Error(`Error al obtener movimientos de venta: ${movementsError.message}`);
    
    // =================================================================================
    // PASO 3: PROCESAR DATOS EN MEMORIA CON MAPS (LA SOLUCIÓN CORRECTA)
    // =================================================================================
    const invoiceDateMap = new Map(allInvoices.map(inv => [inv.serie_correlativo, inv.fecha_emision]));
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

    // Pre-procesamos los movimientos en un Map para un acceso instantáneo
    const movementMap = new Map<string, any>();
    if (saleMovements) {
        for (const m of saleMovements) {
            if (m.products?.code) {
                // Usamos una clave compuesta para garantizar la unicidad por factura y producto
                const key = `${m.related_invoice}-${m.products.code}`;
                movementMap.set(key, m);
            }
        }
    }
    
    // Procesamos las ventas usando el Map
    if (productDetails) {
        for (const detail of productDetails) {
            const invoiceSerial = detail.serie_correlativo_factura;
            const productCode = detail.codigo_producto;
            const lineRevenue = detail.total_linea || 0;

            const movement = movementMap.get(`${invoiceSerial}-${productCode}`);
            // Si no hay movimiento o costo, no podemos calcular la ganancia, pero sí contamos la venta
            
            const date = invoiceDateMap.get(invoiceSerial);
            if (!date) continue;
            
            const day = format(new Date(date), 'yyyy-MM-dd');
            if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };

            // Siempre sumamos el ingreso
            salesByDay[day].sales += lineRevenue;
            
            let costOfGoodsSold = 0;
            if (movement && movement.costo_unitario_al_momento) {
                costOfGoodsSold = (movement.costo_unitario_al_momento || 0) * Math.abs(movement.quantity || 0);
                salesByDay[day].profit += (lineRevenue - costOfGoodsSold);
            }

            // Análisis de productos
            const productId = movement?.products?.id.toString() || productCode;
            if (!productAnalysis[productId]) {
                 productAnalysis[productId] = { 
                    description: movement?.products?.description || detail.descripcion_producto || 'N/A', 
                    category: movement?.products?.category || 'Sin Categoría',
                    totalSold: 0, 
                    totalRevenue: 0, 
                    totalCost: 0 
                };
            }
            productAnalysis[productId].totalRevenue += lineRevenue;
            productAnalysis[productId].totalCost += costOfGoodsSold;
            productAnalysis[productId].totalSold += Math.abs(movement?.quantity || detail.cantidad || 0);
        }
    }
    
    // Procesamos las Notas de Crédito y las restamos
    for (const nc of creditNotes || []) {
        const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        // Asumimos que la NC reversa el costo de la misma forma, idealmente esto se registra en el kardex
        const { data: ncMovements, error: ncMovementsError } = await supabase
            .from('inventory_movements')
            .select('costo_unitario_al_momento, quantity')
            .eq('related_invoice', nc.serie_correlativo)
            .eq('movement_type', 'devolucion');

        let costOfReturn = 0;
        if (!ncMovementsError && ncMovements) {
            costOfReturn = ncMovements.reduce((sum, mov) => sum + (mov.costo_unitario_al_momento || 0) * mov.quantity, 0);
        }
        
        // nc.subtotal es el monto a restar (ya viene positivo de la DB)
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
            const dayData = currentPeriodData.salesByDay[formattedDay] || null;
            return {
                fullDate: formattedDay,
                date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM'),
                Ventas: dayData ? dayData.sales : null,
                Ganancia: dayData ? dayData.profit : null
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

    