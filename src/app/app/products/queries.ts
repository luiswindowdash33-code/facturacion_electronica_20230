
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

// Obtener productos filtrados por tienda (opcional para administradores)
export async function getProducts(tienda_id?: number) {
    const supabase = createSupabaseServerClient(); 
    try {
        let query = supabase
            .from('products')
            .select(`
                id,
                code,
                description,
                price,
                costo_unitario,
                stock,
                igv_type,
                unit_cod,
                category,
                tienda_id,
                url_imagen,
                box_price,
                box_units,
                empresas (
                    id,
                    name
                ),
                product_packages (
                    id,
                    product_id,
                    name,
                    unit_amount,
                    price
                )
            `)
            .not('description', 'like', '[INACTIVO]%')
            .order('id', { ascending: false });

        // Si se proporciona una tienda, filtramos estrictamente por ella
        if (tienda_id) {
            query = query.eq('tienda_id', tienda_id);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching products:', error);
            throw new Error(`Error al obtener los productos: ${error.message}`);
        }
        
        return { data: data || [], error: null };
    } catch (error: any) {
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}
