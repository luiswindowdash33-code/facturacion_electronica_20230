
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";

export async function getInventoryReport() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select('code, description, stock, costo_unitario, tienda_id') // Añadir tienda_id
            .order('description', { ascending: true });

        if (error) {
            console.error('Error fetching inventory report data:', error);
            throw new Error(`Error al obtener los datos del inventario: ${error.message}`);
        }
        
        return { data };

    } catch (error: any) {
        console.error('Catch block error in getInventoryReport:', error);
        return { error: `Ocurrió un error inesperado en el servidor.` };
    }
}
