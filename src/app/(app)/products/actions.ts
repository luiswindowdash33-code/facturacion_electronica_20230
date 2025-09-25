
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
    stock_inicial?: number | null;
};


export async function createManualProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient(true); // Usar service_key para saltar RLS
    try {
        const { error: insertError } = await supabase
            .from('products')
            .insert({
                code: productData.code,
                description: productData.description,
                price: productData.price,
                igv_type: productData.igv_type,
                category: productData.category,
                costo_unitario: productData.costo_unitario,
                box_units: productData.box_units,
                box_price: productData.box_price,
                tienda_id: productData.tienda_id,
                stock: productData.stock_inicial || 0
            });

        if (insertError) {
            console.error('Error al insertar producto:', insertError);
             if (insertError.message.includes('duplicate key value violates unique constraint')) {
                return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
            }
            throw new Error(`Error en la base de datos: ${insertError.message}`);
        }

        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error en la función createManualProduct:', error);
        return { error: error.message };
    }
}


// ESTAS FUNCIONES SE RECONSTRUIRÁN EN PASOS POSTERIORES
// Por ahora, las dejamos vacías o con una implementación mínima para evitar errores.

export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
     // Lógica a implementar
    return { success: true };
}

export async function deleteProduct(id: number) {
    // Lógica a implementar
    return { success: true };
}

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

export async function bulkUpsertProducts(products: any[]) {
    // Lógica a implementar
    return { data: [] };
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
