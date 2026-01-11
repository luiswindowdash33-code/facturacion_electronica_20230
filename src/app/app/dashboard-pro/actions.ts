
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

    const creditNotes = allInvoices.filter(inv => inv.tipo_comprobante === '07');
    const validSalesInvoices = allInvoices.filter(inv =>
        (inv.tipo_comprobante === '01' || inv.tipo_comprobante === '03') && !annulledInvoiceSerials.has(inv.serie_correlativo)
    );
    
    const totalClients = new Set(validSalesInvoices.map(inv => inv.Ruc)).size;
    const totalTransactions = validSalesInvoices.length;

    let totalSales = 0;
    let totalSalesWithIgv = 0;
    
    const salesByDay: { [key: string]: { sales: number; profit: number; salesWithIgv: number } } = {};

    for (const invoice of validSalesInvoices) {
        const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
        if (!salesByDay[day]) {
            salesByDay[day] = { sales: 0, profit: 0, salesWithIgv: 0 };
        }
        salesByDay[day].sales += invoice.subtotal || 0;
        salesByDay[day].salesWithIgv += invoice.total || 0;
        totalSales += invoice.subtotal || 0;
        totalSalesWithIgv += invoice.total || 0;
    }

    for (const nc of creditNotes) {
        if (!annulledInvoiceSerials.has(nc.serie_correlativo)) {
            const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
            if (salesByDay[day]) {
                salesByDay[day].sales += nc.subtotal || 0; 
                salesByDay[day].salesWithIgv += nc.total || 0; 
            } else {
                 salesByDay[day] = { sales: nc.subtotal || 0, profit: 0, salesWithIgv: nc.total || 0 };
            }
            totalSales += nc.subtotal || 0;
            totalSalesWithIgv += nc.total || 0;
        }
    }

    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, descripcion_producto, total_linea, cantidad, igv_type')
        .in('serie_correlativo_factura', allInvoiceSerials);
    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);
    
    const totalProducts = productDetails ? new Set(productDetails.map(d => d.codigo_producto)).size : 0;
    
    const validInvoiceSerialsForUnits = allInvoices
        .filter(inv => !annulledInvoiceSerials.has(inv.serie_correlativo))
        .map(inv => inv.serie_correlativo);

    let totalUnitsSold = 0;
    if (validInvoiceSerialsForUnits.length > 0) {
        const { data: saleItems, error: saleItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('cantidad')
            .in('serie_correlativo_factura', validInvoiceSerialsForUnits);
        
        if (saleItemsError) throw new Error(`Error al obtener ítems de venta: ${saleItemsError.message}`);

        totalUnitsSold = saleItems.reduce((acc, item) => acc + (item.cantidad || 0), 0);
    }
    
    const productCodes = productDetails?.map(d => d.codigo_producto) || [];
    const { data: relatedProducts, error: relatedProductsError } = await supabase
        .from('products')
        .select('id, code, category, igv_type')
        .in('code', productCodes);

    const relatedProductsMap = new Map(relatedProducts?.map(p => [p.code, p]));
    
    
    let movementsQuery = supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(id, code, description, category), movement_type, created_at')
        .or('movement_type.eq.venta,movement_type.eq.devolucion');

    if (tienda_id) {
        movementsQuery = movementsQuery.eq('tienda_id', tienda_id);
    }
        
    const { data: allMovements, error: movementsError } = await movementsQuery;
    if (movementsError) throw new Error(`Error al obtener movimientos de venta/devolución: ${movementsError.message}`);
    
    let totalCostOfGoodsSold = 0;

    if (allMovements) {
        for (const movement of allMovements) {
            if (!movement.related_invoice || annulledInvoiceSerials.has(movement.related_invoice)) continue;
            
            const costWithIgv = movement.costo_unitario_al_momento || 0;
            const costWithoutIgv = costWithIgv / 1.18;
            const lineCost = costWithoutIgv * Math.abs(movement.quantity || 0);
            
            const day = format(new Date(movement.created_at), 'yyyy-MM-dd');
            if (!salesByDay[day]) {
                 salesByDay[day] = { sales: 0, profit: 0, salesWithIgv: 0 };
            }
            
            if (movement.movement_type === 'venta') {
                totalCostOfGoodsSold += lineCost;
                salesByDay[day].profit -= lineCost;
            } else if (movement.movement_type === 'devolucion') {
                totalCostOfGoodsSold -= lineCost;
                 salesByDay[day].profit += lineCost;
            }
        }
    }
    
    Object.keys(salesByDay).forEach(day => {
        salesByDay[day].profit += salesByDay[day].sales;
    });

    const grossProfit = totalSales - totalCostOfGoodsSold;
    
    const salesByCategory: { [key: string]: { total: number; products: { name: string; quantity: number; revenue: number }[] } } = {};
    const salesByCategoryByMonth: { [month: string]: { [category: string]: number } } = {};
    
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenueWithIgv: number, totalRevenueWithoutIgv: number, totalCost: number, dailyProfit: { [date: string]: number } } } = {};


    if (productDetails) {
        for (const detail of productDetails) {
            const invoice = allInvoices.find(inv => inv.serie_correlativo === detail.serie_correlativo_factura);
            if (!invoice || annulledInvoiceSerials.has(invoice.serie_correlativo)) continue;
            
            const productInfo = relatedProductsMap.get(detail.codigo_producto);
            const igvType = detail.igv_type || productInfo?.igv_type || 'Gravado - Operación Onerosa';
            const isGravado = igvType.startsWith('Gravado');

            const monthName = format(new Date(invoice.fecha_emision), 'MMM', { locale: es });
            const lineRevenueWithIgv = detail.total_linea || 0;
            const lineRevenueWithoutIgv = isGravado ? lineRevenueWithIgv / 1.18 : lineRevenueWithIgv;
            const quantitySold = Math.abs(detail.cantidad || 0);

            const isCreditNote = invoice.tipo_comprobante === '07';
            const sign = isCreditNote ? -1 : 1;

            const productCategory = productInfo?.category || 'Sin Categoría';
            
            if (!salesByCategory[productCategory]) {
                salesByCategory[productCategory] = { total: 0, products: [] };
            }
            salesByCategory[productCategory].total += lineRevenueWithoutIgv * sign;

            if (!salesByCategoryByMonth[monthName]) salesByCategoryByMonth[monthName] = {};
            if (!salesByCategoryByMonth[monthName][productCategory]) salesByCategoryByMonth[monthName][productCategory] = 0;
            salesByCategoryByMonth[monthName][productCategory] += lineRevenueWithoutIgv * sign;

            if (!isCreditNote) {
                const existingProductIndex = salesByCategory[productCategory].products.findIndex(p => p.name === detail.descripcion_producto);
                if (existingProductIndex > -1) {
                    salesByCategory[productCategory].products[existingProductIndex].quantity += quantitySold;
                    salesByCategory[productCategory].products[existingProductIndex].revenue += lineRevenueWithoutIgv;
                } else {
                    salesByCategory[productCategory].products.push({ name: detail.descripcion_producto || 'N/A', quantity: quantitySold, revenue: lineRevenueWithoutIgv });
                }
            }
            
            let costOfGoods = 0;
            const relatedMovement = allMovements?.find(m => m.related_invoice === invoice.serie_correlativo && m.products?.code === detail.codigo_producto);
            if (relatedMovement && relatedMovement.costo_unitario_al_momento != null) {
                const costWithIgv = relatedMovement.costo_unitario_al_momento || 0;
                const costWithoutIgv = costWithIgv / 1.18;
                costOfGoods = costWithoutIgv * quantitySold;
            }
            
            const analysisKey = detail.codigo_producto || `desc-${detail.descripcion_producto}`;
            if (!productAnalysis[analysisKey]) {
                 productAnalysis[analysisKey] = { 
                    description: detail.descripcion_producto || 'N/A', 
                    category: productCategory,
                    totalSold: 0, 
                    totalRevenueWithIgv: 0,
                    totalRevenueWithoutIgv: 0,
                    totalCost: 0,
                    dailyProfit: {}
                };
            }

            productAnalysis[analysisKey].totalSold += quantitySold * sign;
            productAnalysis[analysisKey].totalRevenueWithIgv += lineRevenueWithIgv * sign;
            productAnalysis[analysisKey].totalRevenueWithoutIgv += lineRevenueWithoutIgv * sign;
            productAnalysis[analysisKey].totalCost += costOfGoods * sign;
        }
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenueWithoutIgv - data.totalCost,
    }));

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
        const validPayments = payments.filter(p => !annulledInvoiceSerials.has(p.serie_correlativo_factura));
        const paymentCounts = validPayments.reduce((acc, p) => {
            if (p.metodo_pago && p.metodo_pago !== 'Anulacion') {
                acc[p.metodo_pago] = (acc[p.metodo_pago] || 0) + 1;
            }
            return acc;
        }, {} as { [key: string]: number });

        if (Object.keys(paymentCounts).length === 0) return '-';
        return Object.entries(paymentCounts).sort(([, a], [, b]) => b - a)[0][0];
    })();
    
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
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

        const { count: productsInStockCount, error: productsInStockError } = productsInStockResult;
        if (productsInStockError) throw new Error(`Error al contar productos en stock: ${productsInStockError.message}`);
        
        const kpis = {
            totalSales: currentPeriodData.kpis.totalSales,
            totalSalesWithIgv: currentPeriodData.kpis.totalSalesWithIgv,
            grossProfit: currentPeriodData.kpis.grossProfit,
            totalTransactions: currentPeriodData.kpis.totalTransactions,
            totalUnitsSold: currentPeriodData.kpis.totalUnitsSold,
            totalCostOfGoodsSold: currentPeriodData.kpis.totalCostOfGoodsSold,
            topPaymentMethod: currentPeriodData.kpis.topPaymentMethod,
            productsInStock: productsInStockCount || 0,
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
        
        let productsQuery = supabase.from('products').select('id, code, description, stock');
        if (tienda_id) { productsQuery = productsQuery.eq('tienda_id', tienda_id); }
        const { data: allProducts, error: productsError } = await productsQuery;
        if (productsError) throw new Error(`Error al obtener productos: ${productsError.message}`);

        const inventoryValue = allProducts.reduce((sum, p) => sum + (p.stock || 0), 0);

        const allMovementsRange = { from: subDays(dateRange.from, daysInPeriod * 2), to: dateRange.to };
        let movementsQuery = supabase.from('inventory_movements').select('product_id, created_at, quantity, stock_after_movement, movement_type').gte('created_at', allMovementsRange.from.toISOString()).lte('created_at', allMovementsRange.to.toISOString()).order('created_at', { ascending: true });
        if(tienda_id) { movementsQuery = movementsQuery.eq('tienda_id', tienda_id); }
        const { data: allMovements, error: movementsError } = await movementsQuery;
        if(movementsError) throw new Error(`Error al obtener movimientos de inventario: ${movementsError.message}`);

        const rotationProducts = [];
        for (const product of allProducts) {
            const currentSales = currentPeriodData.products.find(p => p.description === product.description);
            const unitsSold = currentSales?.totalSold ?? 0;

            const dailyStocks: number[] = [];
            for (const day of eachDayOfInterval({ start: dateRange.from, end: dateRange.to })) {
                const endOfDayISO = endOfDay(day).toISOString();
                const lastMovementOfDay = allMovements.slice().reverse().find(m => m.product_id === product.id && m.created_at <= endOfDayISO);
                dailyStocks.push(lastMovementOfDay?.stock_after_movement ?? product.stock ?? 0);
            }
            const avgStock = dailyStocks.length > 0 ? dailyStocks.reduce((a, b) => a + b, 0) / dailyStocks.length : 0;
            
            const rotationRate = avgStock > 0 ? unitsSold / avgStock : (unitsSold > 0 ? Infinity : 0);
            
            const dailyAvgSales = unitsSold / daysInPeriod;
            const inventoryDays = dailyAvgSales > 0 ? (product.stock || 0) / dailyAvgSales : Infinity;

            const previousSales = previousPeriodData.products.find(p => p.description === product.description);
            const trend = calculateComparison(currentSales?.totalRevenueWithoutIgv ?? 0, previousSales?.totalRevenueWithoutIgv ?? 0);
            
            const grossProfit = currentSales?.grossProfit ?? 0;
            const totalRevenue = currentSales?.totalRevenueWithoutIgv ?? 0;
            const grossMarginPercentage = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : (grossProfit < 0 ? -100 : 0);
            
            rotationProducts.push({
                id: product.id,
                name: product.description,
                unitsSold: unitsSold,
                totalRevenue: currentSales?.totalRevenueWithoutIgv ?? 0,
                rotationRate,
                grossMargin: grossProfit,
                grossMarginPercentage: grossMarginPercentage,
                inventoryDays: isFinite(inventoryDays) ? Math.round(inventoryDays) : '∞',
                trend,
            });
        }
        
        const rotationSummary = {
          highestRotationProduct: [...rotationProducts].sort((a,b) => b.rotationRate - a.rotationRate)[0]?.name || '-',
          highestRotationValue: [...rotationProducts].sort((a,b) => b.rotationRate - a.rotationRate)[0]?.rotationRate.toFixed(2) || '0',
          mostProfitableProduct: [...rotationProducts].sort((a,b) => b.grossMargin - a.grossMargin)[0]?.name || '-',
          mostProfitableValue: [...rotationProducts].sort((a,b) => b.grossMargin - a.grossMargin)[0]?.grossMargin || 0,
          slowestRotationProduct: [...rotationProducts].sort((a,b) => a.rotationRate - b.rotationRate)[0]?.name || '-',
          slowestRotationValue: [...rotationProducts].sort((a,b) => a.rotationRate - b.rotationRate)[0]?.rotationRate.toFixed(2) || '0',
          excessStockProduct: [...rotationProducts].filter(p=>isFinite(p.inventoryDays)).sort((a,b) => (b.inventoryDays as number) - (a.inventoryDays as number))[0]?.name || '-',
          excessStockDays: [...rotationProducts].filter(p=>isFinite(p.inventoryDays)).sort((a,b) => (b.inventoryDays as number) - (a.inventoryDays as number))[0]?.inventoryDays || '0',
        };

        const recommendations = [];
        const sortedByRotation = [...rotationProducts].sort((a,b) => b.rotationRate - a.rotationRate);
        const sortedByProfit = [...rotationProducts].sort((a,b) => b.grossMargin - a.grossMargin);

        // Oportunidad de Stock (Alerta de Compra)
        const stockOpportunity = sortedByRotation.find(p => p.rotationRate > 1 && isFinite(p.inventoryDays) && p.inventoryDays < 15);
        if (stockOpportunity) {
            recommendations.push({ 
                type: 'opportunity', 
                title: 'Oportunidad de Stock', 
                description: `El producto "${stockOpportunity.name}" tiene una alta rotación (${stockOpportunity.rotationRate.toFixed(1)}x) y te quedan menos de ${stockOpportunity.inventoryDays} días de inventario. Considera reabastecer pronto para no perder ventas.`
            });
        }

        // Revisión de Precios (Optimización de Ganancia)
        const priceReview = sortedByRotation.find(p => p.rotationRate > 1.2 && p.grossMarginPercentage < 15);
        if (priceReview) {
            recommendations.push({ 
                type: 'optimization', 
                title: 'Optimizar Rentabilidad', 
                description: `"${priceReview.name}" es muy popular, pero su margen de ganancia es bajo (${priceReview.grossMarginPercentage.toFixed(1)}%). Evalúa ajustar su precio o negociar un mejor costo con tu proveedor.`
            });
        }

        // Potenciar al "Héroe Silencioso"
        const silentHero = sortedByProfit.find(p => p.grossMarginPercentage > 40 && p.rotationRate < 0.5 && p.rotationRate > 0);
        if (silentHero) {
            recommendations.push({ 
                type: 'optimization', 
                title: 'Potenciar Producto Rentable', 
                description: `"${silentHero.name}" es muy rentable (margen del ${silentHero.grossMarginPercentage.toFixed(1)}%) pero se vende poco. Prueba a darle más visibilidad en tienda o crear un combo para impulsar sus ventas.`
            });
        }
        
        // Alerta de "Stock Muerto"
        const deadStock = rotationProducts.find(p => p.rotationRate === 0 && isFinite(p.inventoryDays) && p.inventoryDays === Infinity && p.unitsSold === 0 && p.grossMargin === 0);
        if (deadStock) {
             recommendations.push({ 
                type: 'risk', 
                title: 'Alerta de Stock Inmovilizado', 
                description: `"${deadStock.name}" no ha registrado ventas en este período. Considera una liquidación o promoción agresiva para recuperar la inversión y liberar espacio.` 
            });
        } else {
            // Lógica original si no se encuentra "stock muerto"
            const slowMover = rotationProducts.sort((a, b) => a.rotationRate - b.rotationRate).find(p => p.rotationRate < 0.5 && isFinite(p.inventoryDays) && p.inventoryDays > 45);
            if (slowMover) {
                recommendations.push({ 
                    type: 'risk', 
                    title: 'Baja Rotación Detectada', 
                    description: `"${slowMover.name}" tiene una rotación muy baja y más de ${slowMover.inventoryDays} días de stock. Lanza una oferta para moverlo.` 
                });
            }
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
