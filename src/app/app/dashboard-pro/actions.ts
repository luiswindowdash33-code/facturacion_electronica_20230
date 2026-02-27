
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay, subDays, format, eachDayOfInterval, differenceInDays, startOfYear, endOfYear, getMonth, parseISO, eachMonthOfInterval } from 'date-fns';
import { es } from 'date-fns/locale';

async function fetchAndProcessData(supabase: any, dateRange: { from: Date; to: Date }, tienda_id?: number) {
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();
    
    let invoicesQuery = supabase
        .from('FACTURACION_SUNAT')
        .select('serie_correlativo, fecha_emision, subtotal, total, tipo_comprobante, doc_afectado, cliente_nombre, Ruc')
        .gte('fecha_emision', startDate)
        .lte('fecha_emision', endDate);

    if (tienda_id) {
        const { data: branch, error: branchError } = await supabase.from('empresas').select('serie_prefijo').eq('id', tienda_id).single();
        if (branch?.serie_prefijo) {
            const prefix = branch.serie_prefijo;
            invoicesQuery = invoicesQuery.or(`serie_correlativo.ilike.F${prefix}%,serie_correlativo.ilike.B${prefix}%,serie_correlativo.ilike.FF${prefix}%,serie_correlativo.ilike.BB${prefix}%`);
        } else {
             return { products: [], kpis: { totalSales: 0, totalSalesWithIgv: 0, grossProfit: 0, profitMargin: 0, totalProducts: 0, totalClients: 0, totalTransactions: 0, totalUnitsSold: 0, totalCostOfGoodsSold: 0, topPaymentMethod: '-' }, salesByDay: {}, salesByCategory: [], salesByCategoryByMonth: [], topProducts: [] };
        }
    }
    
    const { data: allInvoices, error: invoicesError } = await invoicesQuery;
    if (invoicesError) throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);

    if (!allInvoices || allInvoices.length === 0) {
        return { products: [], kpis: { totalSales: 0, totalSalesWithIgv: 0, grossProfit: 0, profitMargin: 0, totalProducts: 0, totalClients: 0, totalTransactions: 0, totalUnitsSold: 0, totalCostOfGoodsSold: 0, topPaymentMethod: '-' }, salesByDay: {}, salesByCategory: [], salesByCategoryByMonth: [], topProducts: [] };
    }
    
    const allInvoiceSerials = allInvoices.map(inv => inv.serie_correlativo);
    
    const { data: payments, error: paymentsError } = await supabase
        .from('DETALLE_PAGOS')
        .select('serie_correlativo_factura, metodo_pago')
        .in('serie_correlativo_factura', allInvoiceSerials);

    const annulledInvoiceSerials = new Set<string>();
    if (payments && !paymentsError) {
        const annulmentPayments = payments.filter(p => p.metodo_pago === 'Anulacion');
        const annulmentCreditNoteSerials = new Set(annulmentPayments.map(p => p.serie_correlativo_factura));
        
        allInvoices.forEach(inv => {
            if (inv.doc_afectado && annulmentCreditNoteSerials.has(inv.serie_correlativo)) {
                annulledInvoiceSerials.add(inv.doc_afectado);
                annulledInvoiceSerials.add(inv.serie_correlativo);
            }
        });
    }

    const validInvoices = allInvoices.filter(inv => !annulledInvoiceSerials.has(inv.serie_correlativo));
    const validInvoiceSerials = validInvoices.map(inv => inv.serie_correlativo);

    const totalClients = new Set(validInvoices.filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03').map(inv => inv.Ruc)).size;
    const totalTransactions = validInvoices.filter(inv => inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03').length;

    let totalSales = 0;
    let totalSalesWithIgv = 0;
    
    const salesByDay: { [key: string]: { sales: number; profit: number; salesWithIgv: number } } = {};

    for (const invoice of validInvoices) {
        const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) {
            salesByDay[day] = { sales: 0, profit: 0, salesWithIgv: 0 };
        }
        
        const saleAmount = invoice.subtotal || 0;
        const saleAmountWithIgv = invoice.total || 0;
        
        salesByDay[day].sales += saleAmount;
        salesByDay[day].salesWithIgv += saleAmountWithIgv;
        totalSales += saleAmount;
        totalSalesWithIgv += saleAmountWithIgv;
    }

    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, descripcion_producto, total_linea, cantidad')
        .in('serie_correlativo_factura', validInvoiceSerials);

    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);
    
    const totalProducts = productDetails ? new Set(productDetails.map(d => d.codigo_producto)).size : 0;
    
    let totalUnitsSold = productDetails?.reduce((acc, item) => acc + (item.cantidad || 0), 0) || 0;
    
    // Obtener movimientos de inventario específicos para calcular costos exactos por producto
    let movementsQuery = supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(code)')
        .in('related_invoice', validInvoiceSerials);
        
    const { data: allMovements, error: movementsError } = await movementsQuery;
    if (movementsError) throw new Error(`Error al obtener movimientos de inventario: ${movementsError.message}`);

    // Mapear movimientos para acceso rápido por producto y factura
    const itemCostsMap = new Map<string, number>();
    if (allMovements) {
        for (const mov of allMovements) {
            if (!mov.related_invoice || !mov.products?.code) continue;
            const key = `${mov.products.code}-${mov.related_invoice}`;
            const costWithIgv = mov.costo_unitario_al_momento || 0;
            const costWithoutIgv = costWithIgv / 1.18;
            const lineCost = costWithoutIgv * Math.abs(mov.quantity);
            
            const currentCost = itemCostsMap.get(key) || 0;
            // Si la cantidad es negativa es venta (suma al costo), si es positiva es devolución (resta al costo)
            itemCostsMap.set(key, mov.quantity < 0 ? currentCost + lineCost : currentCost - lineCost);
        }
    }
    
    const salesByCategory: { [key: string]: { total: number; products: { name: string; quantity: number; revenue: number }[] } } = {};
    const salesByCategoryByMonth: { [month: string]: { [category: string]: number } } = {};
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenueWithIgv: number, totalRevenueWithoutIgv: number, totalCost: number } } = {};
    
    const productCodes = productDetails?.map(d => d.codigo_producto) || [];
    const { data: relatedProducts } = await supabase
        .from('products')
        .select('id, code, category')
        .in('code', productCodes);

    const relatedProductsMap = new Map(relatedProducts?.map(p => [p.code, p]));

    let totalCostOfGoodsSold = 0;

    if (productDetails) {
        for (const detail of productDetails) {
            const invoice = validInvoices.find(inv => inv.serie_correlativo === detail.serie_correlativo_factura);
            if (!invoice) continue;
            
            const productInfo = relatedProductsMap.get(detail.codigo_producto);
            const monthName = format(new Date(invoice.fecha_emision), 'MMM', { locale: es });
            const lineRevenueWithIgv = detail.total_linea || 0;
            const lineRevenueWithoutIgv = lineRevenueWithIgv / 1.18;
            const quantitySold = detail.cantidad || 0;
            const productCategory = productInfo?.category || 'Sin Categoría';
            
            // Costo específico de este producto en esta factura
            const itemKey = `${detail.codigo_producto}-${detail.serie_correlativo_factura}`;
            const itemCost = itemCostsMap.get(itemKey) || 0;
            totalCostOfGoodsSold += itemCost;

            const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
            if (salesByDay[day]) {
                salesByDay[day].profit += (lineRevenueWithoutIgv - itemCost);
            }

            if (!salesByCategory[productCategory]) {
                salesByCategory[productCategory] = { total: 0, products: [] };
            }
            salesByCategory[productCategory].total += lineRevenueWithoutIgv;

            if (!salesByCategoryByMonth[monthName]) salesByCategoryByMonth[monthName] = {};
            if (!salesByCategoryByMonth[monthName][productCategory]) salesByCategoryByMonth[monthName][productCategory] = 0;
            salesByCategoryByMonth[monthName][productCategory] += lineRevenueWithoutIgv;

            const analysisKey = detail.codigo_producto || `desc-${detail.descripcion_producto}`;
            if (!productAnalysis[analysisKey]) {
                 productAnalysis[analysisKey] = { 
                    description: detail.descripcion_producto || 'N/A', 
                    category: productCategory,
                    totalSold: 0, 
                    totalRevenueWithIgv: 0,
                    totalRevenueWithoutIgv: 0,
                    totalCost: 0
                };
            }

            productAnalysis[analysisKey].totalSold += quantitySold;
            productAnalysis[analysisKey].totalRevenueWithIgv += lineRevenueWithIgv;
            productAnalysis[analysisKey].totalRevenueWithoutIgv += lineRevenueWithoutIgv;
            productAnalysis[analysisKey].totalCost += itemCost;
        }
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenueWithoutIgv - data.totalCost,
    }));

    const grossProfit = totalSales - totalCostOfGoodsSold;
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;

    const topProducts = (() => {
        const sortedProducts = processedProducts.filter(p => p.totalRevenueWithoutIgv > 0).sort((a, b) => b.totalRevenueWithoutIgv - a.totalRevenueWithoutIgv);
        const top4 = sortedProducts.slice(0, 4).map(p => ({
            name: p.description,
            value: p.totalRevenueWithoutIgv,
            quantity: p.totalSold,
        }));
        const othersValue = sortedProducts.slice(4).reduce((sum, p) => sum + p.totalRevenueWithoutIgv, 0);
        const othersQuantity = sortedProducts.slice(4).reduce((sum, p) => sum + p.totalSold, 0);
        if (othersValue > 0) {
            top4.push({ name: 'Otros', value: othersValue, quantity: othersQuantity });
        }
        return top4;
    })();
    
    const topPaymentMethod = (() => {
        if (!payments) return '-';
        const validPayments = payments.filter(p => validInvoiceSerials.includes(p.serie_correlativo_factura));
        const paymentCounts = validPayments.reduce((acc, p) => {
            if (p.metodo_pago && p.metodo_pago !== 'Anulacion') {
                acc[p.metodo_pago] = (acc[p.metodo_pago] || 0) + 1;
            }
            return acc;
        }, {} as { [key: string]: number });

        if (Object.keys(paymentCounts).length === 0) return '-';
        return Object.entries(paymentCounts).sort(([, a], [, b]) => b - a)[0][0];
    })();
    
    const processedCategories = Object.entries(salesByCategory).map(([name, data]) => ({
      name,
      value: data.total,
      products: data.products.sort((a, b) => b.revenue - a.revenue),
    })).filter(cat => cat.value > 0).sort((a,b) => b.value - a.value);

    return {
        products: processedProducts,
        kpis: { totalSales, totalSalesWithIgv, grossProfit, profitMargin, totalProducts, totalClients, totalTransactions, totalUnitsSold, totalCostOfGoodsSold, topPaymentMethod },
        salesByDay,
        salesByCategory: processedCategories,
        salesByCategoryByMonth,
        topProducts,
    };
}


function calculateComparison(current: number, previous: number): number {
    if (previous === 0) {
        if (current > 0) return 100.0;
        return 0;
    }
    return ((current - previous) / Math.abs(previous)) * 100;
}


export async function getDashboardData(dateRange: { from: Date; to: Date }, periodType: string, tienda_id?: number) {
    const supabase = createSupabaseServerClient();
    
    try {
        const daysInPeriod = differenceInDays(dateRange.to, dateRange.from) + 1;
        const previousDateRange = {
            from: subDays(dateRange.from, daysInPeriod),
            to: subDays(dateRange.to, daysInPeriod),
        };
        
        let productsInStockQuery = supabase.from('products').select('id', { count: 'exact' }).gt('stock', 0);
        if (tienda_id) {
            productsInStockQuery = productsInStockQuery.eq('tienda_id', tienda_id);
        }
        
        const [currentPeriodData, previousPeriodData, productsInStockResult] = await Promise.all([
             fetchAndProcessData(supabase, dateRange, tienda_id),
             fetchAndProcessData(supabase, previousDateRange, tienda_id),
             productsInStockQuery
        ]);

        const { count: productsInStockCount } = productsInStockResult;
        
        const kpis = {
            ...currentPeriodData.kpis,
            productsInStock: productsInStockCount || 0,
            inventoryValue: 0, // Se calculará abajo
            totalSales_comparison: calculateComparison(currentPeriodData.kpis.totalSales, previousPeriodData.kpis.totalSales),
            totalSalesWithIgv_comparison: calculateComparison(currentPeriodData.kpis.totalSalesWithIgv, previousPeriodData.kpis.totalSalesWithIgv),
            grossProfit_comparison: calculateComparison(currentPeriodData.kpis.grossProfit, previousPeriodData.kpis.grossProfit),
            totalTransactions_comparison: calculateComparison(currentPeriodData.kpis.totalTransactions, previousPeriodData.kpis.totalTransactions),
            totalUnitsSold_comparison: calculateComparison(currentPeriodData.kpis.totalUnitsSold, previousPeriodData.kpis.totalUnitsSold),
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
                return { date: format(month, 'MMM', { locale: es }), Ventas: data.Ventas, Ganancia: data.Ganancia };
            });
        } else {
            const dateInterval = eachDayOfInterval({ start: dateRange.from, end: dateRange.to });
            trendChartData = dateInterval.map(day => {
                const formattedDay = format(day, 'yyyy-MM-dd');
                const dayData = currentPeriodData.salesByDay[formattedDay];
                return {
                    fullDate: formattedDay,
                    date: format(new Date(`${formattedDay}T00:00:00`), 'dd MMM', { locale: es }),
                    Ventas: dayData ? dayData.sales : 0,
                    Ganancia: dayData ? dayData.profit : 0,
                };
            });
        }
        
        const getStackedBarChartData = async () => {
            const yearlyData = await fetchAndProcessData(supabase, { from: startOfYear(new Date()), to: endOfYear(new Date()) }, tienda_id);
            const allCategories = new Set<string>();
            Object.values(yearlyData.salesByCategoryByMonth).forEach(cats => Object.keys(cats).forEach(c => allCategories.add(c)));

            const monthInterval = eachMonthOfInterval({ start: startOfYear(new Date()), end: endOfYear(new Date()) });
            const trendData = monthInterval.map(month => ({ date: format(month, 'MMM', { locale: es }) }));

            const chartData = trendData.map(monthData => {
                const monthSales = yearlyData.salesByCategoryByMonth[monthData.date.toLowerCase()] || {};
                const entry: { [key: string]: any } = { name: monthData.date };
                allCategories.forEach(cat => {
                    entry[cat] = monthSales[cat] || 0;
                });
                return entry;
            });
            return {
                data: chartData,
                categories: Array.from(allCategories)
            };
        };
        const stackedBarChartData = await getStackedBarChartData();
        
        let productsQuery = supabase.from('products').select('id, code, description, stock, costo_unitario');
        if (tienda_id) { productsQuery = productsQuery.eq('tienda_id', tienda_id); }
        const { data: allProducts } = await productsQuery;

        const inventoryValue = (allProducts || []).reduce((sum, p) => sum + ((p.stock || 0) * (p.costo_unitario || 0)), 0);

        const rotationProducts = (allProducts || []).map(product => {
            const currentSales = currentPeriodData.products.find(p => p.description === product.description);
            const previousSales = previousPeriodData.products.find(p => p.description === product.description);
            
            const unitsSold = currentSales?.totalSold ?? 0;
            const grossProfit = currentSales?.grossProfit ?? 0;
            const totalRevenue = currentSales?.totalRevenueWithoutIgv ?? 0;
            
            const avgStock = product.stock || 0; // Simplificado para rotación
            const rotationRate = avgStock > 0 ? unitsSold / avgStock : (unitsSold > 0 ? 10 : 0);
            
            const dailyAvgSales = unitsSold / daysInPeriod;
            const inventoryDays = dailyAvgSales > 0 ? (product.stock || 0) / dailyAvgSales : (product.stock && product.stock > 0 ? 999 : 0);

            return {
                id: product.id,
                name: product.description,
                unitsSold: unitsSold,
                totalRevenue: totalRevenue,
                rotationRate,
                grossMargin: grossProfit,
                grossMarginPercentage: totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : (grossProfit < 0 ? -100 : 0),
                inventoryDays: isFinite(inventoryDays) ? Math.round(inventoryDays) : 999,
                trend: calculateComparison(totalRevenue, previousSales?.totalRevenueWithoutIgv ?? 0),
            };
        });
        
        const activePerformanceProducts = rotationProducts.filter(p => !p.name.includes('[INACTIVO]'));

        const rotationSummary = {
          highestRotationProduct: activePerformanceProducts.sort((a,b) => b.rotationRate - a.rotationRate)[0]?.name || '-',
          highestRotationValue: activePerformanceProducts.sort((a,b) => b.rotationRate - a.rotationRate)[0]?.rotationRate.toFixed(2) || '0',
          mostProfitableProduct: activePerformanceProducts.filter(p => p.grossMargin > 0).sort((a,b) => b.grossMargin - a.grossMargin)[0]?.name || '-',
          mostProfitableValue: activePerformanceProducts.filter(p => p.grossMargin > 0).sort((a,b) => b.grossMargin - a.grossMargin)[0]?.grossMargin || 0,
          slowestRotationProduct: activePerformanceProducts.sort((a,b) => a.rotationRate - b.rotationRate)[0]?.name || '-',
          slowestRotationValue: activePerformanceProducts.sort((a,b) => a.rotationRate - b.rotationRate)[0]?.rotationRate.toFixed(2) || '0',
          excessStockProduct: activePerformanceProducts.sort((a,b) => b.inventoryDays - a.inventoryDays)[0]?.name || '-',
          excessStockDays: activePerformanceProducts.sort((a,b) => b.inventoryDays - a.inventoryDays)[0]?.inventoryDays || '0',
        };

        const recommendations = [];
        
        // ALERTA CRÍTICA: Ventas a Pérdida
        const lossProduct = activePerformanceProducts.find(p => p.unitsSold > 0 && p.grossMargin < 0);
        if (lossProduct) {
            recommendations.push({
                type: 'risk',
                title: '¡ALERTA DE RIESGO! Venta a Pérdida',
                description: `El producto "${lossProduct.name}" registra un margen negativo de ${lossProduct.grossMargin.toFixed(2)}. Verifica tus precios de venta y costos registrados.`
            });
        }

        const stockOpportunity = activePerformanceProducts.find(p => p.rotationRate > 1 && p.inventoryDays < 15);
        if (stockOpportunity) {
            recommendations.push({ 
                type: 'opportunity', 
                title: 'Oportunidad de Stock', 
                description: `"${stockOpportunity.name}" se vende rápido y quedan pocos días de inventario. Reabastece pronto.`
            });
        }

        const priceReview = activePerformanceProducts.find(p => p.rotationRate > 1.2 && p.grossMarginPercentage < 15 && p.grossMarginPercentage > 0);
        if (priceReview) {
            recommendations.push({ 
                type: 'optimization', 
                title: 'Optimizar Rentabilidad', 
                description: `"${priceReview.name}" es popular pero deja poco margen (${priceReview.grossMarginPercentage.toFixed(1)}%). Evalúa ajustar el precio.`
            });
        }
        
        return { 
            kpis: { ...kpis, inventoryValue },
            charts: {
                trend: trendChartData,
                byCategory: currentPeriodData.salesByCategory,
                topProducts: currentPeriodData.topProducts,
                byCategoryByMonth: stackedBarChartData,
                rotationAnalysis: {
                    products: rotationProducts,
                    summary: rotationSummary,
                    recommendations
                }
            }
        };
    } catch(error: any) {
        console.error("Error in getDashboardData:", error);
        throw error;
    }
}
    