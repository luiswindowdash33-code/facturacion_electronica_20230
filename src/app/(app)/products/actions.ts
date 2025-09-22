
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getProducts(tienda_id?: number) {
    // Usamos el cliente normal (anon key) para que RLS aplique
    const supabase = createSupabaseServerClient(false);
    try {
        let query = supabase.from('products').select('*');

        if (tienda_id) {
            query = query.eq('tienda_id', tienda_id);
        }

        const { data, error } = await query.order('description', { ascending: true });

        if (error) {
            console.error('Error fetching products:', error);
            return { data: [], error: `Error al obtener los productos: ${error.message}` };
        }
        return { data: data || [], error: null };
    } catch (error: any) {
        console.error('Catch block error fetching products:', error);
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}
