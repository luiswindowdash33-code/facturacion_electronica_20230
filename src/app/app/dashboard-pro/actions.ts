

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
             return { products: [], kpis: { totalSales: 0, totalSalesWithIgv: 0, grossProfit: 0, profitMargin: 0, totalProducts: 0, totalClients: 0, totalTransactions: 0, totalUnitsSold: 0 }, salesByDay: {}, salesByCategory: [], salesByCategoryByMonth: [] };
        }
    }
    
    const { data: allInvoices, error: invoicesError } = await invoicesQuery;
    if (invoicesError) throw new Error(`Error al obtener comprobantes: ${invoicesError.message}`);

    if (!allInvoices || allInvoices.length === 0) {
        return { products: [], kpis: { totalSales: 0, totalSalesWithIgv: 0, grossProfit: 0, profitMargin: 0, totalProducts: 0, totalClients: 0, totalTransactions: 0, totalUnitsSold: 0 }, salesByDay: {}, salesByCategory: [], salesByCategoryByMonth: [] };
    }
    
    const allInvoiceSerials = allInvoices.map(inv => inv.serie_correlativo);
    
    // Identificar facturas anuladas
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
    let totalCostOfGoodsSold = 0;
    

    const salesByDay: { [key: string]: { sales: number; profit: number; salesWithIgv: number } } = {};

    // 1. Calcular totales de ventas y agrupar por día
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
     // Restar notas de crédito que NO son de anulación
    for (const nc of creditNotes) {
        if (!annulledInvoiceSerials.has(nc.doc_afectado!)) {
            const day = format(new Date(nc.fecha_emision), 'yyyy-MM-dd');
            if (salesByDay[day]) {
                salesByDay[day].sales += nc.subtotal || 0; // subtotal es negativo
                salesByDay[day].salesWithIgv += nc.total || 0; // total es negativo
            }
            totalSales += nc.subtotal || 0;
            totalSalesWithIgv += nc.total || 0;
        }
    }


    const { data: productDetails, error: detailsError } = await supabase
        .from('DETALLE_PRODUCTOS')
        .select('serie_correlativo_factura, codigo_producto, descripcion_producto, total_linea, cantidad')
        .in('serie_correlativo_factura', allInvoiceSerials);
    if (detailsError) throw new Error(`Error al obtener detalles de productos: ${detailsError.message}`);
    
    const totalProducts = productDetails ? new Set(productDetails.map(d => d.codigo_producto)).size : 0;
    
    const salesInvoiceSerials = new Set(validSalesInvoices.map(inv => inv.serie_correlativo));

    const totalUnitsSold = productDetails ? productDetails.reduce((sum, item) => {
        // Sumar unidades de ventas válidas
        if (salesInvoiceSerials.has(item.serie_correlativo_factura)) {
            return sum + (item.cantidad || 0);
        }
        // Restar unidades de notas de crédito que NO son de anulación
        const relatedNC = creditNotes.find(nc => nc.serie_correlativo === item.serie_correlativo_factura);
        if (relatedNC && !annulledInvoiceSerials.has(relatedNC.doc_afectado!)) {
            return sum - (item.cantidad || 0);
        }
        return sum;
    }, 0) : 0;

    
    const productCodes = productDetails?.map(d => d.codigo_producto) || [];
    const { data: relatedProducts, error: relatedProductsError } = await supabase
        .from('products')
        .select('id, code, category')
        .in('code', productCodes);

    const relatedProductsMap = new Map(relatedProducts?.map(p => [p.code, p]));
    
    
    let saleMovementsQuery = supabase
        .from('inventory_movements')
        .select('related_invoice, costo_unitario_al_momento, quantity, product_id, products(id, code, description, category)')
        .eq('movement_type', 'venta');

    if (tienda_id) {
        saleMovementsQuery = saleMovementsQuery.eq('tienda_id', tienda_id);
    }
        
    const { data: saleMovements, error: movementsError } = await saleMovementsQuery;
    if (movementsError) throw new Error(`Error al obtener movimientos de venta: ${movementsError.message}`);
    
    // 2. Calcular costos y ganancia
    if (saleMovements) {
        for (const movement of saleMovements) {
             if (annulledInvoiceSerials.has(movement.related_invoice!)) continue;

            const costWithIgv = movement.costo_unitario_al_momento || 0;
            const costWithoutIgv = costWithIgv / 1.18; // **CORRECCIÓN CLAVE**
            const costOfGoods = costWithoutIgv * Math.abs(movement.quantity || 0);
            totalCostOfGoodsSold += costOfGoods;
        }
    }
    
    const grossProfit = totalSales - totalCostOfGoodsSold;
    
    // Recalcular profit diario correctamente
    Object.keys(salesByDay).forEach(day => {
        salesByDay[day].profit = 0; // Reset
    });
    
    if (saleMovements) {
        for (const movement of saleMovements) {
            const invoice = validSalesInvoices.find(inv => inv.serie_correlativo === movement.related_invoice);
            if (invoice) {
                 const day = format(new Date(invoice.fecha_emision), 'yyyy-MM-dd');
                 const itemDetail = productDetails?.find(d => d.serie_correlativo_factura === invoice.serie_correlativo && d.codigo_producto === movement.products?.code);
                 
                 if (itemDetail && salesByDay[day]) {
                     const lineRevenue = itemDetail.total_linea || 0; // total_linea ya viene sin IGV (subtotal)
                     const costWithIgv = movement.costo_unitario_al_momento || 0;
                     const costWithoutIgv = costWithIgv / 1.18; // **CORRECCIÓN CLAVE**
                     const lineCost = costWithoutIgv * Math.abs(movement.quantity || 0);
                     salesByDay[day].profit += (lineRevenue - lineCost);
                 }
            }
        }
    }


    const salesByCategory: { [key: string]: { total: number; products: { name: string; quantity: number; revenue: number }[] } } = {};
    const salesByCategoryByMonth: { [month: string]: { [category: string]: number } } = {};
    
    const productAnalysis: { [key: string]: { description: string, category: string, totalSold: number, totalRevenue: number, totalCost: number, dailyProfit: { [date: string]: number } } } = {};

    if (productDetails) {
        for (const detail of productDetails) {
            const invoice = allInvoices.find(inv => inv.serie_correlativo === detail.serie_correlativo_factura);
            if (!invoice || annulledInvoiceSerials.has(invoice.serie_correlativo)) continue;

            const monthName = format(new Date(invoice.fecha_emision), 'MMM', { locale: es });
            const lineRevenue = detail.total_linea || 0;
            const quantitySold = Math.abs(detail.cantidad || 0);

            const isCreditNote = invoice.tipo_comprobante === '07';
            const sign = isCreditNote ? -1 : 1;

            const productCategory = relatedProductsMap.get(detail.codigo_producto)?.category || 'Sin Categoría';
            
            if (!salesByCategory[productCategory]) {
                salesByCategory[productCategory] = { total: 0, products: [] };
            }
            salesByCategory[productCategory].total += lineRevenue * sign;

            if (!salesByCategoryByMonth[monthName]) salesByCategoryByMonth[monthName] = {};
            if (!salesByCategoryByMonth[monthName][productCategory]) salesByCategoryByMonth[monthName][productCategory] = 0;
            salesByCategoryByMonth[monthName][productCategory] += lineRevenue * sign;

            if (!isCreditNote) {
                const existingProductIndex = salesByCategory[productCategory].products.findIndex(p => p.name === detail.descripcion_producto);
                if (existingProductIndex > -1) {
                    salesByCategory[productCategory].products[existingProductIndex].quantity += quantitySold;
                    salesByCategory[productCategory].products[existingProductIndex].revenue += lineRevenue;
                } else {
                    salesByCategory[productCategory].products.push({ name: detail.descripcion_producto || 'N/A', quantity: quantitySold, revenue: lineRevenue });
                }
            }
            
            let costOfGoods = 0;
            if (isCreditNote) {
                const { data: ncMovements, error: ncError } = await supabase
                    .from('inventory_movements')
                    .select('costo_unitario_al_momento')
                    .eq('related_invoice', invoice.serie_correlativo)
                    .eq('product_id', relatedProductsMap.get(detail.codigo_producto)?.id)
                    .eq('movement_type', 'devolucion').single();

                if (!ncError && ncMovements) {
                    const costWithIgv = ncMovements.costo_unitario_al_momento || 0;
                    const costWithoutIgv = costWithIgv / 1.18; // **CORRECCIÓN CLAVE**
                    costOfGoods = costWithoutIgv * quantitySold;
                }
            } else {
                 const relatedMovement = saleMovements?.find(m => m.related_invoice === invoice.serie_correlativo && m.products?.code === detail.codigo_producto);
                 if (relatedMovement && relatedMovement.costo_unitario_al_momento != null) {
                    const costWithIgv = relatedMovement.costo_unitario_al_momento || 0;
                    const costWithoutIgv = costWithIgv / 1.18; // **CORRECCIÓN CLAVE**
                    costOfGoods = costWithoutIgv * quantitySold;
                 }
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

            productAnalysis[analysisKey].totalSold += quantitySold * sign;
            productAnalysis[analysisKey].totalRevenue += lineRevenue * sign;
            productAnalysis[analysisKey].totalCost += costOfGoods * sign;
        }
    }
    
    const processedProducts = Object.values(productAnalysis).map(data => ({
        ...data,
        grossProfit: data.totalRevenue - data.totalCost,
    }));
    
    const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    
    const processedCategories = Object.entries(salesByCategory).map(([name, data]) => ({
      name,
      value: data.total,
      products: data.products.sort((a, b) => b.revenue - a.revenue),
    })).filter(cat => cat.value > 0).sort((a,b) => b.value - a.value);

    return {
        products: processedProducts,
        kpis: { totalSales, totalSalesWithIgv, grossProfit, profitMargin, totalProducts, totalClients, totalTransactions, totalUnitsSold },
        salesByDay,
        salesByCategory: processedCategories,
        salesByCategoryByMonth,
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
        const daysDifference = differenceInDays(dateRange.to, dateRange.from) + 1;
        const previousDateRange = {
            from: subDays(dateRange.from, daysDifference),
            to: subDays(dateRange.to, daysDifference),
        };
        
        const [currentPeriodData, previousPeriodData] = await Promise.all([
             fetchAndProcessData(supabase, dateRange, tienda_id),
             fetchAndProcessData(supabase, previousDateRange, tienda_id)
        ]);
        
        const kpis = {
            totalSales: currentPeriodData.kpis.totalSales,
            totalSalesWithIgv: currentPeriodData.kpis.totalSalesWithIgv,
            grossProfit: currentPeriodData.kpis.grossProfit,
            totalTransactions: currentPeriodData.kpis.totalTransactions,
            totalProducts: currentPeriodData.kpis.totalProducts,
            totalClients: currentPeriodData.kpis.totalClients,
            totalUnitsSold: currentPeriodData.kpis.totalUnitsSold,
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

        const allMovementsRange = { from: subDays(dateRange.from, daysDifference * 2), to: dateRange.to };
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
            
            const dailyAvgSales = unitsSold / daysDifference;
            const inventoryDays = dailyAvgSales > 0 ? (product.stock || 0) / dailyAvgSales : Infinity;

            const previousSales = previousPeriodData.products.find(p => p.description === product.description);
            const trend = calculateComparison(currentSales?.totalRevenue ?? 0, previousSales?.totalRevenue ?? 0);
            
            const grossProfit = currentSales?.grossProfit ?? 0;
            const totalRevenue = currentSales?.totalRevenue ?? 0;
            const grossMarginPercentage = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
            
            rotationProducts.push({
                id: product.id,
                name: product.description,
                unitsSold: unitsSold,
                totalRevenue: totalRevenue,
                rotationRate,
                grossMargin: grossProfit,
                grossMarginPercentage: grossMarginPercentage,
                inventoryDays: isFinite(inventoryDays) ? Math.round(inventoryDays) : '∞',
                trend,
            });
        }
        
        const rotationSummary = {
          highestRotationProduct: [...rotationProducts].sort((a,b) => b.rotationRate - a.rotationRate)[0]?.name || '-',
          highestRotationValue: [...rotationProducts].sort((a,b) => b.rotationRate - a.rotationRate)[0]?.rotationRate.toFixed(1) || '0',
          mostProfitableProduct: [...rotationProducts].sort((a,b) => b.grossMargin - a.grossMargin)[0]?.name || '-',
          mostProfitableValue: [...rotationProducts].sort((a,b) => b.grossMargin - a.grossMargin)[0]?.grossMargin || 0,
          slowestRotationProduct: [...rotationProducts].sort((a,b) => a.rotationRate - b.rotationRate)[0]?.name || '-',
          slowestRotationValue: [...rotationProducts].sort((a,b) => a.rotationRate - b.rotationRate)[0]?.rotationRate.toFixed(1) || '0',
          excessStockProduct: [...rotationProducts].filter(p=>isFinite(p.inventoryDays)).sort((a,b) => (b.inventoryDays as number) - (a.inventoryDays as number))[0]?.name || '-',
          excessStockDays: [...rotationProducts].filter(p=>isFinite(p.inventoryDays)).sort((a,b) => (b.inventoryDays as number) - (a.inventoryDays as number))[0]?.inventoryDays || '0',
        };

        const recommendations = [];
        const topRotator = rotationProducts.sort((a,b) => b.rotationRate - a.rotationRate)[0];
        if (topRotator && isFinite(topRotator.inventoryDays) && topRotator.inventoryDays < 7 && topRotator.rotationRate > 1) {
            recommendations.push({ type: 'opportunity', title: 'Aumentar Stock', description: `Considera comprar más de "${topRotator.name}". Se está vendiendo muy rápido (${topRotator.rotationRate.toFixed(1)}x) y podrías quedarte sin inventario.` });
        }

        const slowMover = rotationProducts.sort((a, b) => a.rotationRate - b.rotationRate).find(p => p.rotationRate < 0.5 && isFinite(p.inventoryDays) && p.inventoryDays > 45);
        if (slowMover) {
            recommendations.push({ type: 'risk', title: 'Lanzar Promoción', description: `"${slowMover.name}" tiene una rotación muy baja y más de ${slowMover.inventoryDays} días de stock. Lanza una oferta para moverlo.` });
        }
        
        const lowMarginHighVolume = rotationProducts.find(p => p.unitsSold > 0 && p.totalRevenue > 0 && (p.grossMargin / p.totalRevenue) < 0.15 && p.rotationRate > 1);
        if (lowMarginHighVolume) {
             recommendations.push({ type: 'optimization', title: 'Revisar Margen', description: `"${lowMarginHighVolume.name}" es popular pero su margen es bajo. Revisa su costo o ajusta el precio de venta.` });
        }
        
        return { 
            kpis: { ...kpis, inventoryValue },
            charts: {
                trend: trendChartData,
                byCategory: currentPeriodData.salesByCategory,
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
