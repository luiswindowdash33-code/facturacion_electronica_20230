
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';
import { startOfDay, endOfDay } from 'date-fns';

interface SaleDetail {
    product_id: number;
    description: string;
    quantity: number;
    sale_price_total: number; // Total de venta de la línea (precio * cantidad)
    cost_at_time_of_sale: number;
}

export async function getSalesReport(dateRange: { from: Date; to: Date }) {
    const supabase = createSupabaseServerClient();
    const startDate = startOfDay(dateRange.from).toISOString();
    const endDate = endOfDay(dateRange.to).toISOString();

    try {
        // 1. Obtener todos los movimientos de 'venta' y 'devolucion' en el rango de fechas.
        // Incluye el costo unitario en ese momento.
        const { data: movements, error: movementsError } = await supabase
            .from('inventory_movements')
            .select(`
                product_id,
                quantity,
                costo_unitario_at_movement,
                movement_type,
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

        // 2. Obtener los precios de venta de los detalles de factura.
        const { data: invoiceItems, error: invoiceItemsError } = await supabase
            .from('DETALLE_PRODUCTOS')
            .select('products (id), cantidad, total_linea')
            .in('serie_correlativo_factura', (await supabase
                .from('FACTURACION SUNAT')
                .select('serie_correlativo')
                .gte('fecha_emision', startDate)
                .lte('fecha_emision', endDate)).data?.map(i => i.serie_correlativo) || []);
                
        if (invoiceItemsError) {
            console.error('Error fetching invoice items:', invoiceItemsError);
            throw new Error(`Error al obtener detalles de facturas: ${invoiceItemsError.message}`);
        }

        // 3. Procesar los datos
        const productAnalysis: { [key: number]: { description: string, totalSold: number, totalRevenue: number, totalCost: number } } = {};

        for (const item of invoiceItems) {
            if (item.products?.id) {
                const productId = item.products.id;
                 if (!productAnalysis[productId]) {
                    productAnalysis[productId] = { description: '', totalSold: 0, totalRevenue: 0, totalCost: 0 };
                }
                productAnalysis[productId].totalSold += item.cantidad;
                productAnalysis[productId].totalRevenue += item.total_linea; // total_linea es valor venta (sin IGV)
            }
        }
        
        for (const movement of movements) {
            if (movement.product_id && movement.products) {
                 if (!productAnalysis[movement.product_id]) {
                    // This might happen for manual adjustments, but should be rare for sales.
                     productAnalysis[movement.product_id] = { description: movement.products.description, totalSold: 0, totalRevenue: 0, totalCost: 0 };
                } else {
                     productAnalysis[movement.product_id].description = movement.products.description;
                }
                
                const quantity = Math.abs(movement.quantity);
                const cost = movement.costo_unitario_at_movement || 0;
                
                if (movement.movement_type === 'venta') {
                    productAnalysis[movement.product_id].totalCost += quantity * cost;
                } else if (movement.movement_type === 'devolucion') {
                    productAnalysis[movement.product_id].totalCost -= quantity * cost;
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

        const mostProfitable = sortedByProfit.slice(0, 5).map(p => ({ name: p.description, Ganancia: p.grossProfit }));
        const leastProfitable = sortedByProfit.slice(-5).reverse().map(p => ({ name: p.description, Ganancia: p.grossProfit }));
        const mostRotated = sortedByRotation.slice(0, 5).map(p => ({ name: p.description, Unidades: p.totalSold }));
        const leastRotated = sortedByRotation.slice(-5).reverse().map(p => ({ name: p.description, Unidades: p.totalSold }));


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
