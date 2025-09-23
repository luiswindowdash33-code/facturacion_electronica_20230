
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
    stock?: number | null;
    box_units?: number | null;
    box_price?: number | null;
    tienda_id?: number | null;
};

// Obtener todos los productos
export async function getProducts() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select(`
                id,
                code,
                description,
                price,
                costo_unitario,
                stock,
                igv_type,
                category,
                box_units,
                box_price,
                tienda_id,
                empresas (
                    id,
                    name
                )
            `)
            .order('id', { ascending: false });

        if (error) {
            console.error('Error fetching products:', error);
            throw new Error(`Error al obtener los productos: ${error.message}`);
        }
        
        return { data: data || [], error: null };
    } catch (error: any) {
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}

// Crear un nuevo producto usando la función RPC mejorada que devuelve el ID y crea el movimiento.
export async function createProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient();
    try {
        // Llama a la función RPC que ahora hace todo el trabajo
        // (crea producto e inserta movimiento de kardex con cantidad 0)
        const { error, data } = await supabase.rpc('create_product', {
            p_code: productData.code,
            p_description: productData.description,
            p_price: productData.price,
            p_igv_type: productData.igv_type,
            p_category: productData.category || null,
            p_costo_unitario: productData.costo_unitario || null,
            p_stock: productData.stock || 0,
            p_box_units: productData.box_units || null,
            p_box_price: productData.box_price || null,
            p_tienda_id: productData.tienda_id || null,
        });

        if (error) {
            console.error('Error creating product via RPC:', error);
            throw new Error(`Error al crear el producto: ${error.message}`);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true, data };

    } catch (error: any) {
        console.error('Error in createProduct function:', error);
        return { error: error.message };
    }
}


// Actualizar un producto via RPC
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
    const supabase = createSupabaseServerClient();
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

// Ajustar stock via RPC
export async function adjustStock(productId: number, newStock: number, reason: string, newUnitCost?: number | null) {
    const supabase = createSupabaseServerClient(); 
    try {
        const { error } = await supabase.rpc('adjust_product_stock', {
            p_product_id: productId,
            p_new_stock: newStock,
            p_reason: reason,
            p_new_unit_cost: newUnitCost
        });

        if (error) {
            console.error('Error adjusting stock via RPC:', error);
            throw new Error(`Error al ajustar el stock: ${error.message}`);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

    } catch (error: any) {
        return { error: `Error al ajustar el stock: ${error.message}` };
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

// Nueva función para carga masiva
export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient();
    const results = [];

    for (const productData of products) {
        try {
            // Buscar si el producto ya existe por código y tienda
            const { data: existingProduct, error: findError } = await supabase
                .from('products')
                .select('id, stock')
                .eq('code', productData.code)
                .eq('tienda_id', productData.tienda_id)
                .single();

            if (findError && findError.code !== 'PGRST116') { // PGRST116 = no rows found
                throw findError;
            }

            if (existingProduct) {
                // Producto existe, actualizar
                const newStock = (existingProduct.stock || 0) + productData.stock_change;
                const { error: adjustError } = await adjustStock(
                    existingProduct.id,
                    newStock,
                    'Carga masiva Excel',
                    productData.costo_unitario || null
                );
                if (adjustError) throw new Error(adjustError);
                
                // Actualizar otros campos si es necesario (ej: precio)
                if (productData.price !== null || productData.description !== null) {
                    await updateProduct(existingProduct.id, {
                        description: productData.description,
                        price: productData.price,
                        category: productData.category,
                        igv_type: productData.igv_type,
                        box_price: productData.box_price,
                        box_units: productData.box_units,
                    });
                }
                
                results.push({ upserted_code: productData.code, status: 'UPDATED', message: `Stock añadido: ${productData.stock_change}` });

            } else {
                // Producto no existe, crear
                const payload: ProductPayload = {
                    ...productData,
                    stock: productData.stock_change
                };
                const { error: createError } = await createProduct(payload);
                if (createError) throw new Error(createError);
                
                results.push({ upserted_code: productData.code, status: 'CREATED', message: `Stock inicial: ${productData.stock_change}` });
            }
        } catch (error: any) {
            results.push({ upserted_code: productData.code, status: 'ERROR', message: error.message });
        }
    }
    
    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { data: results };
}
