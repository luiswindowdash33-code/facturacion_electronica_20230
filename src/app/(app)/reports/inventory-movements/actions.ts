
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

export async function getInventoryMovements(filters: { productId?: number, dateRange?: { from: Date, to: Date }}) {
    const supabase = createSupabaseServerClient();
    try {
        let query = supabase
            .from('inventory_movements')
            .select(`
                id,
                movement_date,
                quantity,
                stock_after_movement,
                type,
                reason,
                products (
                    id,
                    code,
                    description
                )
            `)
            .order('movement_date', { ascending: false });

        if (filters.productId) {
            query = query.eq('product_id', filters.productId);
        }

        if (filters.dateRange?.from && filters.dateRange?.to) {
            query = query.gte('movement_date', filters.dateRange.from.toISOString())
                         .lte('movement_date', filters.dateRange.to.toISOString());
        }

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching inventory movements:', error);
            throw new Error(`Error al obtener los movimientos: ${error.message}`);
        }
        
        return { data };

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
