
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
            console.error('Error fetching products from Supabase:', error);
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
        const { error } = await supabase.rpc('create_product', {
            p_box_price: productData.box_price,
            p_box_units: productData.box_units,
            p_category: productData.category,
            p_code: productData.code,
            p_description: productData.description,
            p_igv_type: productData.igv_type,
            p_price: productData.price,
            p_costo_unitario: productData.costo_unitario,
            p_stock: productData.stock
        });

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
        const { error } = await supabase.rpc('update_product', {
            p_id: id,
            p_box_price: productData.box_price,
            p_box_units: productData.box_units,
            p_category: productData.category,
            p_code: productData.code,
            p_description: productData.description,
            p_igv_type: productData.igv_type,
            p_price: productData.price,
            p_costo_unitario: productData.costo_unitario,
            p_stock: productData.stock
        });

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

export async function adjustStock(productId: number, quantity: number, movementType: 'compra' | 'ajuste', reason: string) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('adjust_product_stock', {
            p_product_id: productId,
            p_quantity: quantity,
            p_movement_type: movementType,
            p_reason: reason
        });
        if (error) throw error;
        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };
    } catch (error: any) {
        console.error('Error adjusting stock:', error);
        return { error: `Error al ajustar el stock: ${error.message}` };
    }
}
