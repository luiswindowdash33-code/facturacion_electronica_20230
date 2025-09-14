
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getProducts() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select('*')
            .order('id', { ascending: false });

        if (error) {
            // Log a más detalle en el servidor
            console.error('Error fetching products from Supabase:', error);
            // Retornar un error más amigable
            return { data: [], error: `Error al obtener los productos: ${error.message}` };
        }
        return { data: data || [], error: null };
    } catch (error: any) {
        console.error('Catch block error fetching products:', error);
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}


export async function createProduct(productData: any) {
    const supabase = createSupabaseServerClient();
    try {
        // Usar .insert() que es más flexible que RPC para cambios de columnas
        const { error } = await supabase.from('products').insert([
            {
                code: productData.code,
                description: productData.description,
                category: productData.category,
                igv_type: productData.igv_type,
                price: productData.price,
                stock: productData.stock,
                box_units: productData.box_units,
                box_price: productData.box_price,
            }
        ]);

        if (error) throw error;
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating product:', error);
        return { error: `Error al crear el producto: ${error.message}` };
    }
}

export async function updateProduct(id: number, productData: any) {
    const supabase = createSupabaseServerClient();
    try {
        // Usar .update() en lugar de RPC para evitar errores de caché de esquema
        const { error } = await supabase.from('products').update({
            code: productData.code,
            description: productData.description,
            category: productData.category,
            igv_type: productData.igv_type,
            price: productData.price,
            stock: productData.stock,
            box_units: productData.box_units,
            box_price: productData.box_price,
        }).eq('id', id);


        if (error) throw error;
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating product:', error);
        return { error: `Error al actualizar el producto: ${error.message}` };
    }
}

export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('delete_product', { p_id: id });
        if (error) throw error;
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting product:', error);
        return { error: `Error al eliminar el producto: ${error.message}` };
    }
}
