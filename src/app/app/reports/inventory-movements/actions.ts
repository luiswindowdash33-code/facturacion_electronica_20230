
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { endOfDay } from 'date-fns';

export async function getInventoryMovements(filters: { dateRange?: { from?: Date, to?: Date }}) {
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

        if (filters.dateRange?.from && filters.dateRange?.to) {
            query = query
                .gte('created_at', filters.dateRange.from.toISOString())
                .lte('created_at', endOfDay(filters.dateRange.to).toISOString());
        }

        let { data: movements, error: movementsError } = await query;

        if (movementsError) {
            console.error('Error fetching inventory movements:', movementsError);
            throw new Error(`Error al obtener los movimientos: ${movementsError.message}`);
        }
        
        if (!movements || movements.length === 0) {
            return { data: [] };
        }

        // 1. Identificar las Notas de Crédito (movimientos de devolución)
        const creditNoteMovements = movements.filter(m => m.related_invoice && (m.related_invoice.startsWith('FF') || m.related_invoice.startsWith('BB')));
        
        if (creditNoteMovements.length > 0) {
            // 2. Obtener los números de serie de esas Notas de Crédito
            const ncSeries = creditNoteMovements.map(m => m.related_invoice).filter((value): value is string => value !== null);
            
            // 3. Consultar la tabla DETALLE_PAGOS para buscar los pagos de tipo 'Anulacion'
            const { data: paymentData, error: paymentError } = await supabase
                .from('DETALLE_PAGOS')
                .select('serie_correlativo_factura, metodo_pago')
                .in('serie_correlativo_factura', ncSeries)
                .eq('metodo_pago', 'Anulacion');

            if (!paymentError && paymentData) {
                const anulationSerials = new Set(paymentData.map(p => p.serie_correlativo_factura));

                // 4. Añadir una propiedad a los movimientos que son anulaciones
                movements = movements.map(mov => {
                    if (mov.related_invoice && anulationSerials.has(mov.related_invoice)) {
                        return { ...mov, is_anulacion: true }; // Aquí se añade la marca
                    }
                    return mov;
                });
            }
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
