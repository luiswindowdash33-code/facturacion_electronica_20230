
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
    const supabase = createSupabaseServerClient();
    try {
        const { data: existingProduct, error: fetchError } = await supabase
            .from('products')
            .select('id')
            .eq('code', productData.code)
            .eq('tienda_id', productData.tienda_id)
            .single();

        if (fetchError && fetchError.code !== 'PGRST116') {
            throw new Error(`Error al verificar el producto: ${fetchError.message}`);
        }

        if (existingProduct) {
            return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
        }

        // Inserción directa en lugar de llamar a RPC
        const { error: insertError } = await supabase.from('products').insert({
            code: productData.code,
            description: productData.description,
            price: productData.price,
            igv_type: productData.igv_type,
            category: productData.category || null,
            costo_unitario: productData.costo_unitario || 0,
            stock: productData.stock_inicial || 0,
            box_units: productData.box_units || null,
            box_price: productData.box_price || null,
            tienda_id: productData.tienda_id || null,
        });
        
        if (insertError) {
             console.error('Error creating manual product via insert:', insertError);
            throw new Error(`Error al crear el producto: ${insertError.message}`);
        }

        // Si hay stock inicial, se debe registrar el movimiento.
        // Por simplicidad, se puede agregar esta lógica aquí o en un trigger de BD.
        // Por ahora, solo creamos el producto. La lógica de movimiento de stock puede añadirse después.

        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error in createManualProduct function:', error);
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
