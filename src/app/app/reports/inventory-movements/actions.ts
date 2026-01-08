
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
        
        const creditNoteMovements = movements.filter(m => 
            (m.movement_type === 'devolucion' || (m.movement_type === 'venta' && m.quantity > 0)) && // Captura devoluciones o ventas positivas (entradas)
            m.related_invoice && 
            (m.related_invoice.startsWith('FF') || m.related_invoice.startsWith('BB'))
        );
        
        if (creditNoteMovements.length > 0) {
            const ncSeries = creditNoteMovements.map(m => m.related_invoice).filter((value): value is string => value !== null);
            
            const { data: paymentData, error: paymentError } = await supabase
                .from('DETALLE_PAGOS')
                .select('serie_correlativo_factura, metodo_pago')
                .in('serie_correlativo_factura', ncSeries)
                .eq('metodo_pago', 'Anulacion');

            if (!paymentError && paymentData) {
                const anulationSerials = new Set(paymentData.map(p => p.serie_correlativo_factura));

                // Marcar movimientos como anulación y asegurar que el tipo sea 'devolucion' para los que no son anulación.
                movements = movements.map(mov => {
                    if (mov.related_invoice && anulationSerials.has(mov.related_invoice)) {
                        return { ...mov, is_anulacion: true };
                    }
                    if (mov.related_invoice && ncSeries.includes(mov.related_invoice) && !anulationSerials.has(mov.related_invoice)) {
                        // Si es una nota de crédito que NO es anulación, forzar el tipo a 'devolucion'
                        return { ...mov, movement_type: 'devolucion' };
                    }
                    return mov;
                });
            } else {
                 // Si no hay anulaciones, simplemente marcamos las devoluciones
                 movements = movements.map(mov => {
                    if (mov.related_invoice && ncSeries.includes(mov.related_invoice)) {
                        return { ...mov, movement_type: 'devolucion' };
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
