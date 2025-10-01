
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { subDays, startOfDay, endOfDay } from 'date-fns';

export async function getInventoryMovements(filters: { dateRange?: { from: Date, to: Date }}) {
    const supabase = createSupabaseServerClient();
    try {
        let range = filters.dateRange;
        // Si no se provee un rango, por defecto se usan los últimos 5 días.
        if (!range) {
            const to = endOfDay(new Date());
            const from = startOfDay(subDays(new Date(), 4)); // 5 días incluyendo hoy
            range = { from, to };
        }

        let movementsQuery = supabase
            .from('inventory_movements')
            .select('id, created_at, quantity, stock_after_movement, movement_type, related_invoice, product_id, costo_unitario_al_momento')
            .order('created_at', { ascending: false });

        if (range?.from && range?.to) {
            movementsQuery = movementsQuery
                .gte('created_at', range.from.toISOString())
                .lte('created_at', range.to.toISOString());
        }

        const { data: movements, error: movementsError } = await movementsQuery;

        if (movementsError) {
            console.error('Error fetching inventory movements:', movementsError);
            throw new Error(`Error al obtener los movimientos: ${movementsError.message}`);
        }

        if (!movements || movements.length === 0) {
            return { data: [] };
        }

        const productIds = [...new Set(movements.map(m => m.product_id).filter(id => id !== null))];

        if (productIds.length === 0) {
            return { data: movements.map(m => ({...m, products: null})) };
        }

        const { data: products, error: productsError } = await supabase
            .from('products')
            .select('id, code, description, tienda_id, category')
            .in('id', productIds);
        
        if (productsError) {
            console.error('Error fetching products for movements:', productsError);
            throw new Error(`Error al obtener los productos: ${productsError.message}`);
        }

        const productMap = new Map(products.map(p => [p.id, p]));

        const joinedData = movements.map(movement => {
            const productInfo = movement.product_id ? productMap.get(movement.product_id) : null;
            return {
                ...movement,
                products: productInfo || null
            };
        });

        return { data: joinedData };

    } catch (error: any) {
        console.error('Catch block error in getInventoryMovements:', error);
        return { error: `Ocurrió un error inesperado en el servidor.` };
    }
}


export async function getProductsForFilter() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select('id, description, code')
            .order('description', { ascending: true });
        
        if (error) throw error;
        
        return { data };

    } catch (error: any) {
        return { error: `Error al obtener productos: ${error.message}` };
    }
}
