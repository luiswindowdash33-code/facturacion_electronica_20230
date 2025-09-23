'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

export async function getInventoryMovements(filters: { tiendaId?: number, dateRange?: { from: Date, to: Date }}) {
    const supabase = createSupabaseServerClient();
    try {
        let query = supabase
            .from('inventory_movements')
            .select(`
                id,
                created_at,
                quantity,
                stock_after_movement,
                movement_type,
                related_invoice,
                products (
                    id,
                    code,
                    description,
                    tienda_id
                )
            `)
            .order('created_at', { ascending: false });

        if (filters.tiendaId) {
            // First, get product IDs for the given store
            const { data: productIds, error: productError } = await supabase
                .from('products')
                .select('id')
                .eq('tienda_id', filters.tiendaId);

            if (productError) {
                throw new Error(`Error fetching products for store filter: ${productError.message}`);
            }

            const ids = productIds.map(p => p.id);
            if (ids.length > 0) {
                query = query.in('product_id', ids);
            } else {
                // If the store has no products, there are no movements to show.
                return { data: [] };
            }
        }

        if (filters.dateRange?.from && filters.dateRange?.to) {
            query = query.gte('created_at', filters.dateRange.from.toISOString())
                         .lte('created_at', filters.dateRange.to.toISOString());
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
