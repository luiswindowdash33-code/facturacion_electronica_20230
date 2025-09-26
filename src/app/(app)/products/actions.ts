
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
        const { error } = await supabase.rpc('create_product_with_stock', {
            p_code: productData.code,
            p_description: productData.description,
            p_price: productData.price,
            p_igv_type: productData.igv_type,
            p_category: productData.category,
            p_costo_unitario: productData.costo_unitario,
            p_box_units: productData.box_units,
            p_box_price: productData.box_price,
            p_tienda_id: productData.tienda_id,
            p_stock_inicial: productData.stock_inicial
        });

        if (error) {
            console.error('Error al llamar a RPC create_product_with_stock:', error);
            if (error.message.includes('duplicate key value violates unique constraint')) {
                return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
            }
            throw new Error(`Error en la base de datos: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error en la función createManualProduct:', error);
        return { error: error.message };
    }
}


export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    const supabase = createSupabaseServerClient();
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
            console.error('Error en RPC update_product:', error);
            throw new Error(error.message);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error al actualizar el producto:', error);
        return { error: `Error al actualizar el producto: ${error.message}` };
    }
}

export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('delete_product', { p_id: id });
        if (error) {
            console.error('Error en RPC delete_product:', error);
            throw new Error(error.message);
        }
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error al eliminar producto:', error);
        return { error: `Error al eliminar el producto: ${error.message}` };
    }
}

export async function adjustStock(productId: number, quantityChange: number, reason: string, newUnitCost?: number | null) {
    const supabase = createSupabaseServerClient();
    
    // Si es una COMPRA (se provee costo), llamamos a la función consolidada.
    if (newUnitCost !== undefined && newUnitCost !== null && quantityChange > 0) {
        try {
            const { error } = await supabase.rpc('create_purchase_movement', {
                p_product_id: productId,
                p_purchase_quantity: quantityChange,
                p_purchase_cost: newUnitCost,
                p_reason: reason
            });

            if (error) {
                console.error('Error en RPC create_purchase_movement:', error);
                throw new Error(`Error en la base de datos al registrar la compra: ${error.message}`);
            }
        } catch (error: any) {
            return { error: `Error al ejecutar el registro de compra: ${error.message}` };
        }
    } else {
        // Lógica para ajustes simples (sin cambio de costo)
        try {
             const { data: product, error: productError } = await supabase.from('products').select('stock, tienda_id').eq('id', productId).single();
             if (productError || !product) {
                 throw new Error('No se pudo encontrar el producto para ajustar stock.');
             }
             
             const newStock = (product.stock || 0) + quantityChange;

             // Actualizar stock
             const { error: updateError } = await supabase.from('products').update({ stock: newStock }).eq('id', productId);
             if (updateError) throw updateError;
             
             // Registrar en Kardex
             const { error: movementError } = await supabase.from('inventory_movements').insert({
                 product_id: productId,
                 tienda_id: product.tienda_id,
                 movement_type: 'ajuste',
                 quantity: quantityChange,
                 stock_after_movement: newStock,
                 related_invoice: reason
             });
             if (movementError) throw movementError;

        } catch (error: any) {
            console.error('Error en ajuste de stock manual:', error);
            return { error: `Error al ajustar el stock y Kardex: ${error.message}` };
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { success: true };
}


export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.rpc('bulk_upsert_products', {
            products_json: products
        });

        if (error) {
            console.error('Error en RPC bulk_upsert_products:', error);
            throw new Error(`Error en la base de datos: ${error.message}`);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { data };
    } catch (error: any) {
        console.error('Error en la función bulkUpsertProducts:', error);
        return { error: `Ocurrió un error en el servidor: ${error.message}` };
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
