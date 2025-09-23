'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

export async function getInventoryMovements(filters: { dateRange?: { from: Date, to: Date }}) {
    const supabase = createSupabaseServerClient();
    try {
        // Step 1: Fetch all movements
        let movementsQuery = supabase
            .from('inventory_movements')
            .select('id, created_at, quantity, stock_after_movement, movement_type, related_invoice, product_id')
            .order('created_at', { ascending: false });

        if (filters.dateRange?.from && filters.dateRange?.to) {
            movementsQuery = movementsQuery.gte('created_at', filters.dateRange.from.toISOString())
                                           .lte('created_at', filters.dateRange.to.toISOString());
        }

        const { data: movements, error: movementsError } = await movementsQuery;

        if (movementsError) {
            console.error('Error fetching inventory movements:', movementsError);
            throw new Error(`Error al obtener los movimientos: ${movementsError.message}`);
        }

        if (!movements || movements.length === 0) {
            return { data: [] };
        }

        // Step 2: Fetch all products
        const { data: products, error: productsError } = await supabase
            .from('products')
            .select('id, code, description, tienda_id');
        
        if (productsError) {
            console.error('Error fetching products for movements:', productsError);
            throw new Error(`Error al obtener los productos: ${productsError.message}`);
        }

        // Step 3: Join them in code
        const productMap = new Map(products.map(p => [p.id, p]));

        const joinedData = movements.map(movement => ({
            ...movement,
            products: productMap.get(movement.product_id) || null
        }));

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
