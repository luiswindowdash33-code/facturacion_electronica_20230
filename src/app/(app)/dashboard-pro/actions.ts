
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays, startOfYear, endOfYear, getYear, parseISO, startOfMonth, endOfMonth, eachMonthOfInterval, getMonth, addMonths } from 'date-fns';
import { es } from 'date-fns/locale';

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
             return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {}, salesByCategory: [] };
        }
    }
    
    const { data: allInvoices, error: invoicesError } = await invoicesQuery;
    if (invoicesError) throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);

    if (!allInvoices || allInvoices.length === 0) {
        return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {}, salesByCategory: [] };
    }

    const salesInvoices = allInvoices.filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03');
    const creditNotes = allInvoices.filter(inv => inv.tipo_comprobante === '07');
    const salesInvoiceSerials = salesInvoices.map(inv => inv.serie_correlativo);

    if (salesInvoiceSerials.length === 0 && creditNotes.length === 0) {
         return { products: [], kpis: { totalSales: 0, grossProfit: 0, profitMargin: 0 }, salesByDay: {}, salesByCategory: [] };
    }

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
    
    const invoiceDateMap = new Map(allInvoices.map(inv => [inv.serie_correlativo, inv.fecha_emision]));
    const salesByDay: { [key: string]: { sales: number, profit: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number, dailyProfit: { [date: string]: number } } } = {};
    
    // La estructura ahora contendrá el total y la lista de productos
    const salesByCategory: { [key: string]: { total: number; products: { name: string; quantity: number; revenue: number }[] } } = {};


    if (productDetails) {
        for (const detail of productDetails) {
            const invoiceSerial = detail.serie_correlativo_factura;
            const lineRevenue = detail.total_linea || 0;
            const quantitySold = Math.abs(detail.cantidad || 0);
            
            const date = invoiceDateMap.get(invoiceSerial);
            if (!date) continue;

            const day = format(new Date(date), 'yyyy-MM-dd');
            if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
            salesByDay[day].sales += lineRevenue;
            
            let costOfGoodsSold = 0;
            const productCategory = relatedProductsMap.get(detail.codigo_producto)?.category || 'Sin Categoría';
            
            if (!salesByCategory[productCategory]) {
                salesByCategory[productCategory] = { total: 0, products: [] };
            }
            salesByCategory[productCategory].total += lineRevenue;

            const existingProductIndex = salesByCategory[productCategory].products.findIndex(p => p.name === detail.descripcion_producto);
            if (existingProductIndex > -1) {
                salesByCategory[productCategory].products[existingProductIndex].quantity += quantitySold;
                salesByCategory[productCategory].products[existingProductIndex].revenue += lineRevenue;
            } else {
                salesByCategory[productCategory].products.push({
                    name: detail.descripcion_producto || 'N/A',
                    quantity: quantitySold,
                    revenue: lineRevenue,
                });
            }

            const relatedMovement = saleMovements.find(m => m.related_invoice === invoiceSerial && m.products?.code === detail.codigo_producto);

            let profit = lineRevenue; // Default profit is revenue if no cost found
            if (relatedMovement && relatedMovement.costo_unitario_al_momento != null) {
                costOfGoodsSold = (relatedMovement.costo_unitario_al_momento || 0) * quantitySold;
                profit = lineRevenue - costOfGoodsSold;
                salesByDay[day].profit += profit;
            }

            const analysisKey = detail.codigo_producto || `desc-${detail.descripcion_producto}`;
            if (!productAnalysis[analysisKey]) {
                 productAnalysis[analysisKey] = { 
                    description: detail.descripcion_producto || 'N/A', 
                    category: productCategory,
                    totalSold: 0, 
                    totalRevenue: 0, 
                    totalCost: 0,
                    dailyProfit: {}
                };
            }
            productAnalysis[analysisKey].totalRevenue += lineRevenue;
            productAnalysis[analysisKey].totalCost += costOfGoodsSold;
            productAnalysis[analysisKey].totalSold += quantitySold;
            
            if (!productAnalysis[analysisKey].dailyProfit[day]) {
                productAnalysis[analysisKey].dailyProfit[day] = 0;
            }
            productAnalysis[analysisKey].dailyProfit[day] += profit;
        }
    }
    
    for (const nc of creditNotes || []) {
        const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) salesByDay[day] = { sales: 0, profit: 0 };
        
        const { data: ncMovements, error: ncMovementsError } = await supabase
            .from('inventory_movements')
            .select('costo_unitario_al_momento, quantity, products(category, code, description)')
            .eq('related_invoice', nc.serie_correlativo)
            .eq('movement_type', 'devolucion');

        let costOfReturn = 0;
        if (!ncMovementsError && ncMovements) {
             for (const mov of ncMovements) {
                const returnCost = (mov.costo_unitario_al_momento || 0) * mov.quantity;
                costOfReturn += returnCost;
                
                const returnedProfit = mov.quantity * (mov.costo_unitario_al_momento || 0) - (nc.subtotal / ncMovements.length); // Simplified

                if (mov.products) {
                    const analysisKey = mov.products.code || `desc-${mov.products.description}`;
                    if (productAnalysis[analysisKey]) {
                         if (!productAnalysis[analysisKey].dailyProfit[day]) {
                            productAnalysis[analysisKey].dailyProfit[day] = 0;
                        }
                        productAnalysis[analysisKey].dailyProfit[day] -= returnedProfit;
                    }
                }

                // Restar del total de la categoría
                const category = mov.products?.category || 'Sin Categoría';
                if (salesByCategory[category]) {
                    const affectedLineRevenue = nc.subtotal / ncMovements.length;
                    salesByCategory[category].total += affectedLineRevenue;
                }
            }
        }
        
        salesByDay[day].sales += nc.subtotal; 
        salesByDay[day].profit += (nc.subtotal - costOfReturn);
    }

    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    const totalSales = Object.values(salesByDay).reduce((sum, day) => sum + day.sales, 0);
    const grossProfit = Object.values(salesByDay).reduce((sum, day) => sum + day.profit, 0);
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
    const processedCategories = Object.entries(salesByCategory).map(([name, data]) => ({
      name,
      value: data.total,
      products: data.products.sort((a, b) => b.revenue - a.revenue),
    })).filter(cat => cat.value > 0).sort((a,b) => b.value - a.value);

    return {
        products: processedProducts,
        kpis: { totalSales, grossProfit, profitMargin },
        salesByDay,
        salesByCategory: processedCategories,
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
        const allCategories = new Set<string>();
        currentPeriodData.salesByCategory.forEach(cat => allCategories.add(cat.name));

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
            const chartData = monthInterval.map(month => {
                const monthIndex = getMonth(month);
                const data = monthlyData[monthIndex] || { Ventas: 0, Ganancia: 0 };
                return {
                    date: format(month, 'MMM', { locale: es }),
                    Ventas: data.Ventas,
                    Ganancia: data.Ganancia,
                };
            });
            trendChartData = chartData;

        } else { // Daily
            const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
            const chartData = dateInterval.map(day => {
                const formattedDay = format(day, 'yyyy-MM-dd');
                const dayData = currentPeriodData.salesByDay[formattedDay];
                return {
                    fullDate: formattedDay,
                    date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM', { locale: es }),
                    Ventas: dayData ? dayData.sales : 0,
                    Ganancia: dayData ? dayData.profit : 0,
                };
            });
            trendChartData = chartData;
        }
        
        const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });

        const mostProfitableProducts = [...currentPeriodData.products]
            .sort((a, b) => b.grossProfit - a.grossProfit)
            .slice(0, topN)
            .filter(p => p.grossProfit > 0)
            .map(p => {
                const monthlyProfit: { [key: number]: number } = {};
                for (const day in p.dailyProfit) {
                    const monthIndex = getMonth(parseISO(day));
                    if (!monthlyProfit[monthIndex]) {
                        monthlyProfit[monthIndex] = 0;
                    }
                    monthlyProfit[monthIndex] += p.dailyProfit[day];
                }

                const monthlyProfitData = Array.from({ length: 12 }, (_, i) => ({
                    month: format(new Date(2000, i, 1), 'MMM', { locale: es }),
                    Ganancia: monthlyProfit[i] || 0,
                }));
                
                return { 
                    name: p.description, 
                    Ganancia: p.grossProfit, 
                    monthlyProfitData,
                    totalSold: p.totalSold
                }
            });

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
                byCategory: currentPeriodData.salesByCategory,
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
