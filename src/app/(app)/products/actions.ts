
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

// =================================================================
// FUNCIÓN DE CREACIÓN DE PRODUCTO - VERSIÓN FINAL Y SEGURA
// Utiliza una inserción directa y simple. NO llama a ninguna función RPC.
// Es imposible que esta función inserte movimientos en el Kardex.
// =================================================================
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
            stock: 0, // El stock SIEMPRE se crea en 0. Se maneja con compras/ajustes.
            box_units: productData.box_units,
            box_price: productData.box_price,
            tienda_id: productData.tienda_id,
        }).single(); // .single() para que falle si el producto ya existe (control de duplicados)

        if (error) {
            console.error('Error creating product directly:', error);
            if (error.code === '23505') { // Código de error para violación de unicidad
                 throw new Error(`El producto con el código '${productData.code}' ya existe en esa tienda.`);
            }
            throw new Error(`Error al crear el producto: ${error.message}`);
        }
        
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error in createProduct function:', error);
        return { error: error.message };
    }
}

// =================================================================
// FUNCIÓN DE ACTUALIZACIÓN DE PRODUCTO - VERSIÓN FINAL Y SEGURA
// Utiliza una actualización directa. NO llama a ninguna función RPC.
// =================================================================
export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.from('products').update({
            code: productData.code,
            description: productData.description,
            price: productData.price,
            igv_type: productData.igv_type,
            category: productData.category,
            costo_unitario: productData.costo_unitario,
            box_units: productData.box_units,
            box_price: productData.box_price,
            tienda_id: productData.tienda_id
        }).eq('id', id);

        if (error) {
            console.error('Error updating product directly:', error);
            throw new Error(`Error al actualizar el producto: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

// Borrar un producto via RPC (Esta es segura, solo borra)
export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        // Por seguridad, primero verificamos si hay stock.
        const { data: product, error: fetchError } = await supabase.from('products').select('stock').eq('id', id).single();
        if (fetchError || !product) {
            throw new Error('Producto no encontrado o error al verificar stock.');
        }
        if (product.stock !== 0) {
            throw new Error('No se puede eliminar un producto con stock. Por favor, ajuste el stock a cero primero.');
        }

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

// Ajustar stock (para compras y correcciones) - ESTA ES BUENA, NO SE TOCA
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

// =================================================================
// FUNCIÓN DE CARGA MASIVA - VERSIÓN FINAL Y SEGURA
// NO llama a ninguna función RPC. Usa un bucle de inserciones/actualizaciones seguras.
// NO registra movimientos de stock aquí. El stock inicial se debe añadir por separado.
// =================================================================
export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient(true);
    const results = [];

    for (const p of products) {
        try {
            // Intenta encontrar el producto existente
            const { data: existingProduct, error: findError } = await supabase
                .from('products')
                .select('id')
                .eq('code', p.code)
                .eq('tienda_id', p.tienda_id)
                .single();
            
            if (findError && findError.code !== 'PGRST116') { // PGRST116 = no rows found, lo cual es ok
                throw findError;
            }

            if (existingProduct) {
                // Si existe, actualiza
                const { error: updateError } = await supabase.from('products').update({
                    description: p.description,
                    price: p.price,
                    igv_type: p.igv_type,
                    category: p.category,
                    costo_unitario: p.costo_unitario,
                    box_units: p.box_units,
                    box_price: p.box_price,
                }).eq('id', existingProduct.id);

                if (updateError) throw updateError;
                results.push({ upserted_code: p.code, status: 'UPDATED', message: 'Producto actualizado.' });
            } else {
                // Si no existe, inserta con stock 0
                const { error: insertError } = await supabase.from('products').insert({
                    code: p.code,
                    description: p.description,
                    price: p.price,
                    igv_type: p.igv_type,
                    category: p.category,
                    costo_unitario: p.costo_unitario || 0,
                    stock: 0,
                    box_units: p.box_units,
                    box_price: p.box_price,
                    tienda_id: p.tienda_id,
                });
                if (insertError) throw insertError;
                results.push({ upserted_code: p.code, status: 'CREATED', message: 'Producto creado con stock 0.' });
            }
        } catch (error: any) {
            results.push({ upserted_code: p.code, status: 'ERROR', message: error.message });
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { data: results };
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
