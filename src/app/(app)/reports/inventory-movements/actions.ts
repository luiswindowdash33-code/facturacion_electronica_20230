
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { subDays, startOfDay, endOfDay } from 'date-fns';

export async function getInventoryMovements(filters: { dateRange?: { from: Date, to: Date }}) {
    const supabase = createSupabaseServerClient();
    try {
        let range = filters.dateRange;
        if (!range) {
            const to = endOfDay(new Date());
            const from = startOfDay(subDays(new Date(), 4));
            range = { from, to };
        }

        let movementsQuery = supabase
            .from('inventory_movements')
            .select(`
                id,
                created_at,
                quantity,
                stock_after_movement,
                movement_type,
                related_invoice,
                product_id,
                costo_unitario_al_momento,
                products (
                    id,
                    code,
                    description,
                    tienda_id
                )
            `)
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

        return { data: movements || [] };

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
