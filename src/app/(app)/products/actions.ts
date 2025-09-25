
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

// CORREGIDO Y RECONSTRUIDO: Llama a la nueva función RPC segura que SOLO crea el producto.
export async function createProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('create_product', {
            p_code: productData.code,
            p_description: productData.description,
            p_price: productData.price,
            p_igv_type: productData.igv_type,
            p_category: productData.category,
            p_costo_unitario: productData.costo_unitario,
            p_stock: 0, // Este parámetro se ignora en la nueva función, pero se pasa por compatibilidad.
            p_box_units: productData.box_units,
            p_box_price: productData.box_price,
            p_tienda_id: productData.tienda_id
        });

        if (error) {
            console.error('Error creating product via RPC:', error);
            throw new Error(`Error al crear el producto: ${error.message}`);
        }
        
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error in createProduct function:', error);
        return { error: error.message };
    }
}


// CORREGIDO Y RECONSTRUIDO: Llama a la nueva función RPC segura que SOLO actualiza el producto.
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

// Borrar un producto via RPC (Esta función no toca el kardex, se mantiene)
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

// Ajustar stock (para compras y correcciones - Esta es una de las únicas formas válidas de tocar el Kardex)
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

// CORREGIDO Y RECONSTRUIDO: Llama a la nueva función RPC segura que SOLO crea/actualiza productos.
// El stock inicial deberá añadirse a través de la carga masiva o un ajuste manual.
export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient(true);
    try {
        // Mapea a la nueva estructura que la RPC espera. No se pasa 'stock_change'.
        const productsToUpsert = products.map(p => ({
          code: p.code,
          description: p.description,
          price: p.price,
          igv_type: p.igv_type,
          category: p.category,
          costo_unitario: p.costo_unitario,
          box_units: p.box_units,
          box_price: p.box_price,
          tienda_id: p.tienda_id,
        }));

        const { data, error } = await supabase.rpc('bulk_upsert_products', { p_products: productsToUpsert });
        
        if (error) {
            console.error('Error en RPC bulk_upsert_products:', error);
            throw new Error(error.message);
        }

        revalidatePath('/products');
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
