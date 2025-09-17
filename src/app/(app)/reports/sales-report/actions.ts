
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

export async function getSalesReport(dateRange: { from: Date; to: Date }) {
    const supabase = createSupabaseServerClient();
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();

    try {
        // 1. Obtener todos los movimientos de 'venta' y 'devolucion' en el rango de fechas.
        // Ahora sí podemos obtener el costo histórico correcto desde la nueva columna.
        const { data: movements, error: movementsError } = await supabase
            .from('inventory_movements')
            .select(`
                product_id,
                quantity,
                costo_unitario_al_momento,
                movement_type,
                related_invoice,
                products (description)
            `)
            .gte('created_at', startDate)
            .lte('created_at', endDate)
            .in('movement_type', ['venta', 'devolucion']);

        if (movementsError) {
            console.error('Error fetching movements:', movementsError);
            throw new Error(`Error al obtener movimientos de inventario: ${movementsError.message}`);
        }
        
        if (!movements || movements.length === 0) {
            return { data: {
                kpis: { totalSales: 0, cogs: 0, grossProfit: 0, profitMargin: 0 },
                charts: { mostProfitable: [], leastProfitable: [], mostRotated: [], leastRotated: [] }
            }};
        }

        const invoiceSerials = movements.map(m => m.related_invoice).filter(Boolean) as string[];

        // 2. Obtener los precios de venta de los detalles de factura.
        const { data: invoiceItems, error: invoiceItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('serie_correlativo_factura, codigo_producto, total_linea, cantidad')
            .in('serie_correlativo_factura', invoiceSerials);
                
        if (invoiceItemsError) {
            console.error('Error fetching invoice items:', invoiceItemsError);
            throw new Error(`Error al obtener detalles de facturas: ${invoiceItemsError.message}`);
        }

        // 3. Procesar y cruzar los datos
        const productAnalysis: { [key: number]: { description: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

        for (const movement of movements) {
            if (!movement.product_id || !movement.products) continue;

            const productId = movement.product_id;
            
            if (!productAnalysis[productId]) {
                productAnalysis[productId] = { 
                    description: movement.products.description, 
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
            } else if (movement.movement_type === 'devolucion') {
                productAnalysis[productId].totalCost -= quantity * costAtTimeOfSale;
                productAnalysis[productId].totalSold -= quantity;
            }
        }
        
        if(invoiceItems) {
            for (const item of invoiceItems) {
                // We need to find the product ID from the product code
                const movement = movements.find(m => m.related_invoice === item.serie_correlativo_factura);
                if (movement && movement.product_id) {
                    const productId = movement.product_id;
                    if(productAnalysis[productId]) {
                        productAnalysis[productId].totalRevenue += item.total_linea; // total_linea es valor venta (sin IGV)
                    }
                }
            }
        }
        
        
        const processedProducts = Object.entries(productAnalysis).map(([id, data]) => ({
            productId: Number(id),
            description: data.description,
            totalSold: data.totalSold,
            totalRevenue: data.totalRevenue, // Total sales without tax
            totalCost: data.totalCost,
            grossProfit: data.totalRevenue - data.totalCost,
            profitMargin: data.totalRevenue > 0 ? ((data.totalRevenue - data.totalCost) / data.totalRevenue) * 100 : 0
        }));

        // 4. Calcular KPIs
        const totalSales = processedProducts.reduce((sum, p) => sum + p.totalRevenue, 0);
        const cogs = processedProducts.reduce((sum, p) => sum + p.totalCost, 0);
        const grossProfit = totalSales - cogs;
        const profitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
        
        // 5. Preparar datos para gráficos
        const sortedByProfit = [...processedProducts].sort((a, b) => b.grossProfit - a.grossProfit);
        const sortedByRotation = [...processedProducts].sort((a, b) => b.totalSold - a.totalSold);

        const mostProfitable = sortedByProfit.slice(0, 5).filter(p => p.grossProfit > 0).map(p => ({ name: p.description, Ganancia: p.grossProfit }));
        const leastProfitable = sortedByProfit.filter(p => p.grossProfit < sortedByProfit[0].grossProfit).slice(-5).reverse().map(p => ({ name: p.description, Ganancia: p.grossProfit }));
        const mostRotated = sortedByRotation.slice(0, 5).filter(p => p.totalSold > 0).map(p => ({ name: p.description, Unidades: p.totalSold }));
        const leastRotated = sortedByRotation.filter(p => p.totalSold > 0 && p.totalSold < sortedByRotation[0].totalSold).slice(-5).reverse().map(p => ({ name: p.description, Unidades: p.totalSold }));


        return { data: {
            kpis: {
                totalSales: totalSales,
                cogs,
                grossProfit,
                profitMargin
            },
            charts: {
                mostProfitable,
                leastProfitable,
                mostRotated,
                leastRotated
            }
        }};

    } catch (error: any) {
        console.error('Error in getSalesReport:', error);
        return { error: `Ocurrió un error en el servidor: ${error.message}` };
    }
}
