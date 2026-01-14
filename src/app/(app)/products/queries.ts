
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

// Obtener todos los productos (seguro para el cliente)
export async function getProducts() {
    // Usa el cliente por defecto (anon key), seguro para llamar desde el cliente.
    const supabase = createSupabaseServerClient(); 
    try {
        const { data, error } = await supabase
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

        if (error) {
            console.error('Error fetching products:', error);
            throw new Error(`Error al obtener los productos: ${error.message}`);
        }
        
        return { data: data || [], error: null };
    } catch (error: any) {
        // Este error se mostrará si algo falla en el servidor de forma inesperada.
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}
