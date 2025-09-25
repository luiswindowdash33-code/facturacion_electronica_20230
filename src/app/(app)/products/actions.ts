
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export type ProductPayload = {
    code: string;
    description: string;
    price: number;
    igv_type: string;
    category?: string | null;
    costo_unitario?: number | null;
    box_units?: number | null;
    box_price?: number | null;
    tienda_id?: number | null;
};

// CORREGIDO Y FINAL: Esta función AHORA solo crea el producto con un insert simple.
// NO llama a ninguna función RPC que pueda tocar el Kardex.
// Esto elimina la causa raíz de la fila duplicada con costo cero.
export async function createProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.from('products').insert({
            code: productData.code,
            description: productData.description,
            price: productData.price,
            igv_type: productData.igv_type,
            category: productData.category,
            costo_unitario: productData.costo_unitario || 0,
            stock: 0, // El stock siempre se crea en 0. Se maneja con compras/ajustes.
            box_units: productData.box_units,
            box_price: productData.box_price,
            tienda_id: productData.tienda_id,
        });

        if (error) {
            console.error('Error creating product directly:', error);
            throw new Error(`Error al crear el producto: ${error.message}`);
        }
        
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error in createProduct function:', error);
        return { error: error.message };
    }
}


// Actualizar un producto via RPC
export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    const supabase = createSupabaseServerClient(true); // Usar service key
    try {
        const { error } = await supabase.rpc('update_product', {
            p_id: id,
            p_code: productData.code,
            p_description: productData.description,
            p_price: productData.price,
            p_igv_type: productData.igv_type,
            p_category: productData.category,
            p_costo_unitario: productData.costo_unitario,
            p_box_units: productData.box_units,
            p_box_price: productData.box_price,
            p_tienda_id: productData.tienda_id
        });

        if (error) {
            console.error('Error updating product via RPC:', error);
            throw new Error(`Error al actualizar el producto: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

// Borrar un producto via RPC
export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient(true); // Usar service key
    try {
        const { error } = await supabase.rpc('delete_product', { p_id: id });

        if (error) {
            console.error('Error deleting product via RPC:', error);
            throw new Error(`Error al eliminar el producto: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

// Ajustar stock (para compras y correcciones)
export async function adjustStock(productId: number, quantityChange: number, reason: string, newUnitCost?: number | null) {
    const supabase = createSupabaseServerClient(true); 
    try {
        const { data, error } = await supabase.rpc('adjust_product_stock', {
            p_product_id: productId,
            p_quantity_change: quantityChange,
            p_reason: reason,
            p_new_unit_cost: newUnitCost
        });

        if (error) {
            console.error('Error en RPC adjust_product_stock:', error);
            throw new Error(error.message);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

    } catch (error: any) {
        return { error: `Error al ajustar el stock: ${error.message}` };
    }
}

// Carga masiva de productos (Crear o Actualizar)
export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { data, error } = await supabase.rpc('bulk_upsert_products', { p_products: products });
        
        if (error) {
            console.error('Error en RPC bulk_upsert_products:', error);
            throw new Error(error.message);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { data: data };

    } catch (error: any) {
        return { error: `Error en la carga masiva: ${error.message}` };
    }
}

// Obtener todas las tiendas para el formulario
export async function getBranchesForForm() {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase
      .from('empresas')
      .select('id, name')
      .order('name');
      
    if (error) throw error;
    return { data };
  } catch (error: any) {
    return { error: `Error al obtener las tiendas: ${error.message}` };
  }
}
