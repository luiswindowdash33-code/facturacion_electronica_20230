
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export type ProductPayload = {
    code: string;
    description: string;
    price: number;
    igv_type: string;
    unit_code: string; // <-- CAMBIO: Añadido
    category?: string | null;
    costo_unitario?: number | null;
    tienda_id?: number | null;
    stock_inicial?: number | null;
};

export type ProductPackagePayload = {
    id?: number;
    product_id: number;
    name: string;
    unit_amount: number;
    price: number;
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
            p_tienda_id: productData.tienda_id,
            p_stock_inicial: productData.stock_inicial,
            p_unit_code: productData.unit_code, // <-- CAMBIO: Se pasa el nuevo parámetro
            p_box_units: null, // Campo obsoleto
            p_box_price: null, // Campo obsoleto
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
            p_tienda_id: productData.tienda_id,
            p_unit_code: productData.unit_code, // <-- CAMBIO: Se pasa en la actualización
            p_box_units: null, // Campo obsoleto
            p_box_price: null, // Campo obsoleto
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
    try {
        const { error } = await supabase.rpc('adjust_product_stock', {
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
    const supabase = createSupabaseServerClient();
    const results = [];

    for (const product of products) {
        try {
            // Intentamos crear o actualizar el producto usando la función individual
            const { error } = await supabase.rpc('create_product_with_stock', {
                p_code: product.code,
                p_description: product.description,
                p_price: product.price,
                p_igv_type: product.igv_type,
                p_category: product.category,
                p_costo_unitario: product.costo_unitario,
                p_box_units: null,
                p_box_price: null,
                p_tienda_id: product.tienda_id,
                p_stock_inicial: product.stock_change, // La función espera stock_inicial
                p_unit_code: product.unit_code || 'NIU' // <-- CAMBIO: Añadido para carga masiva
            });

            if (error) {
                // Si el producto ya existe (llave duplicada), intentamos actualizarlo.
                if (error.message.includes('duplicate key value violates unique constraint')) {
                    // Primero, obtenemos el ID del producto existente.
                    const { data: existingProduct, error: findError } = await supabase
                        .from('products')
                        .select('id')
                        .eq('code', product.code)
                        .eq('tienda_id', product.tienda_id)
                        .single();
                    
                    if (findError || !existingProduct) {
                         throw new Error(`No se pudo encontrar el producto existente con código ${product.code} para actualizarlo.`);
                    }
                    
                    // Actualizamos el producto (sin stock).
                    const { error: updateError } = await supabase.rpc('update_product', {
                        p_id: existingProduct.id,
                        p_code: product.code,
                        p_description: product.description,
                        p_price: product.price,
                        p_igv_type: product.igv_type,
                        p_category: product.category,
                        p_costo_unitario: product.costo_unitario,
                        p_box_units: null,
                        p_box_price: null,
                        p_tienda_id: product.tienda_id,
                        p_unit_code: product.unit_code || 'NIU' // <-- CAMBIO: Añadido para carga masiva
                    });

                    if (updateError) throw updateError;
                    
                    // Y si hay un cambio de stock, lo ajustamos por separado.
                    if (product.stock_change && product.stock_change !== 0) {
                        const { error: stockError } = await supabase.rpc('adjust_product_stock', {
                            p_product_id: existingProduct.id,
                            p_quantity_change: product.stock_change,
                            p_reason: 'Ajuste por carga masiva',
                            p_new_unit_cost: product.costo_unitario
                        });
                        if (stockError) throw stockError;
                    }

                    results.push({ upserted_code: product.code, status: 'UPDATED', message: 'Producto actualizado y stock ajustado.' });

                } else {
                    throw error; // Otro tipo de error
                }
            } else {
                 results.push({ upserted_code: product.code, status: 'CREATED', message: 'Producto creado exitosamente.' });
            }
        } catch (e: any) {
            console.error(`Error procesando el producto ${product.code}:`, e);
            results.push({ upserted_code: product.code, status: 'ERROR', message: e.message });
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { data: results, error: null };
}

// --- START: Funciones para Paquetes de Productos ---

export async function getProductPackages(productId: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('product_packages')
            .select('*')
            .eq('product_id', productId)
            .order('name');
        if (error) throw error;
        return { data };
    } catch (error: any) {
        return { error: `Error al obtener los paquetes: ${error.message}` };
    }
}

export async function upsertProductPackage(packageData: ProductPackagePayload) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('upsert_product_package', {
            p_id: packageData.id || null,
            p_product_id: packageData.product_id,
            p_name: packageData.name,
            p_unit_amount: packageData.unit_amount,
            p_price: packageData.price
        });
        if (error) throw error;
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error al guardar el paquete vía RPC:', error);
        return { error: `Error al guardar el paquete: ${error.message}` };
    }
}

export async function deleteProductPackage(packageId: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('delete_product_package', { p_package_id: packageId });
        if (error) throw error;
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: `Error al eliminar el paquete: ${error.message}` };
    }
}

// --- END: Funciones para Paquetes de Productos ---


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
