

'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export type ProductPayload = {
    code: string;
    description: string;
    price: number;
    igv_type: string;
    unit_cod: string;
    category?: string | null;
    costo_unitario?: number | null;
    tienda_id?: number | null;
    stock_inicial?: number | null;
    url_imagen?: string | null;
};

export type ProductPackagePayload = {
    id?: number;
    product_id: number;
    name: string;
    unit_amount: number;
    price: number;
};


export async function getNextProductCode() {
    const supabase = createSupabaseServerClient();
    try {
        const { data: allProducts, error: fetchError } = await supabase
            .from('products')
            .select('code');

        if (fetchError) {
            throw new Error(`Error de base de datos: ${fetchError.message}`);
        }

        if (!allProducts || allProducts.length === 0) {
            return { data: 'P001', error: null };
        }

        const codeNumbers = allProducts
            .map(product => {
                const match = product.code.match(/^P(\d+)$/);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(num => num > 0);

        const lastNumber = codeNumbers.length > 0 ? Math.max(...codeNumbers) : 0;
        const nextNumber = lastNumber + 1;
        const nextCode = `P${String(nextNumber).padStart(3, '0')}`;
        
        return { data: nextCode, error: null };

    } catch (error: any) {
        console.error('Error fetching next product code:', error);
        return { data: null, error: `No se pudo generar el código de producto: ${error.message}` };
    }
}


export async function createManualProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient();
    const { stock_inicial, ...restOfData } = productData;

    try {
        const { data: newProduct, error } = await supabase
            .from('products')
            .insert({ ...restOfData, stock: stock_inicial || 0 })
            .select('id')
            .single();

        if (error) {
            console.error('Error al insertar el producto:', error);
            if (error.message.includes('duplicate key value violates unique constraint')) {
                return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
            }
            throw new Error(`Error en la base de datos: ${error.message}`);
        }
        
        if (stock_inicial && stock_inicial !== 0 && newProduct) {
             const { error: movementError } = await supabase.rpc('adjust_product_stock', {
                p_product_id: newProduct.id,
                p_quantity_change: stock_inicial,
                p_reason: 'Stock Inicial',
                p_new_unit_cost: productData.costo_unitario
            });
            if (movementError) {
                // El producto se creó, pero el movimiento falló. Se podría registrar o manejar.
                console.warn(`Producto creado con ID ${newProduct.id}, pero falló el registro del movimiento de stock: ${movementError.message}`);
            }
        }

        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error en la función createManualProduct:', error);
        return { error: error.message };
    }
}

export async function getProductByCode(code: string, tienda_id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select('id')
            .eq('code', code)
            .eq('tienda_id', tienda_id)
            .single();
        
        if (error) {
             if (error.code === 'PGRST116') { // No rows found
                return { data: null, error: `No se encontró el producto con código ${code} en la tienda ${tienda_id}.` };
            }
            throw error;
        }

        return { data };

    } catch (error: any) {
        console.error('Error en getProductByCode:', error);
        return { data: null, error: error.message };
    }
}


export async function updateProduct(id: number, productData: Partial<ProductPayload & { box_units: number | null, box_price: number | null }>) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase
            .from('products')
            .update({
                code: productData.code,
                description: productData.description,
                price: productData.price,
                igv_type: productData.igv_type,
                category: productData.category,
                costo_unitario: productData.costo_unitario,
                tienda_id: productData.tienda_id,
                unit_cod: productData.unit_cod,
                url_imagen: productData.url_imagen,
                box_units: productData.box_units,
                box_price: productData.box_price,
            })
            .eq('id', id);


        if (error) {
            console.error('Error en Supabase update_product:', error);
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
    let lastGeneratedCodeNum = -1;

    for (const product of products) {
        try {
            let finalCode = product.code;

            if (!finalCode || String(finalCode).trim() === '') {
                if (lastGeneratedCodeNum === -1) {
                    const { data: nextCodeData } = await getNextProductCode();
                    if (!nextCodeData) throw new Error('No se pudo generar un nuevo código de producto.');
                    lastGeneratedCodeNum = parseInt(nextCodeData.replace('P', ''), 10);
                } else {
                    lastGeneratedCodeNum++;
                }
                finalCode = `P${String(lastGeneratedCodeNum).padStart(3, '0')}`;
            }

            const { data: createdProductData, error: createError } = await supabase.rpc('create_product_with_stock_and_return_id', {
                p_code: finalCode,
                p_description: product.description,
                p_price: product.price,
                p_igv_type: product.igv_type,
                p_category: product.category,
                p_costo_unitario: product.costo_unitario,
                p_box_units: product.box_units,
                p_box_price: product.box_price,
                p_tienda_id: product.tienda_id,
                p_stock_inicial: product.stock_change,
                p_unit_cod: product.unit_cod || 'NIU',
            }).single();

            if (createError) {
                if (createError.message.includes('duplicate key value violates unique constraint')) {
                    const { data: existingProduct, error: findError } = await supabase
                        .from('products')
                        .select('id')
                        .eq('code', finalCode)
                        .eq('tienda_id', product.tienda_id)
                        .single();
                    
                    if (findError || !existingProduct) {
                         throw new Error(`No se pudo encontrar el producto existente con código ${finalCode} para actualizarlo.`);
                    }
                    
                    const { error: updateError } = await supabase.rpc('update_product', {
                        p_id: existingProduct.id,
                        p_code: finalCode,
                        p_description: product.description,
                        p_price: product.price,
                        p_igv_type: product.igv_type,
                        p_category: product.category,
                        p_costo_unitario: product.costo_unitario,
                        p_box_units: product.box_units,
                        p_box_price: product.box_price,
                        p_tienda_id: product.tienda_id,
                        p_unit_cod: product.unit_cod || 'NIU',
                        p_url_imagen: product.url_imagen || null,
                    });

                    if (updateError) throw updateError;
                    
                    if (product.stock_change && product.stock_change !== 0) {
                        const { error: stockError } = await supabase.rpc('adjust_product_stock', {
                            p_product_id: existingProduct.id,
                            p_quantity_change: product.stock_change,
                            p_reason: 'Ajuste por carga masiva',
                            p_new_unit_cost: product.costo_unitario
                        });
                        if (stockError) throw stockError;
                    }

                    results.push({ upserted_code: finalCode, status: 'UPDATED', message: 'Producto actualizado y stock ajustado.' });

                } else {
                    throw createError;
                }
            } else {
                 if (createdProductData && product.url_imagen) {
                     await updateProduct(createdProductData.new_product_id, { url_imagen: product.url_imagen });
                 }
                 results.push({ upserted_code: finalCode, status: 'CREATED', message: 'Producto creado exitosamente.' });
            }
        } catch (e: any) {
            console.error(`Error procesando el producto ${product.code || 'SIN_CODIGO'}:`, e);
            results.push({ upserted_code: product.code || 'SIN_CODIGO', status: 'ERROR', message: e.message });
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { data: results, error: null };
}

export async function uploadProductImage(fileDataUrl: string, fileName: string): Promise<{ data?: string, error?: string }> {
    const supabase = createSupabaseServerClient(true);
    const fileExt = fileName.split('.').pop();
    const newFileName = `${Date.now()}.${fileExt}`;
    const filePath = `product-images/${newFileName}`;
    
    const base64String = fileDataUrl.split(',')[1];
    if (!base64String) {
        return { error: 'Formato de imagen no válido.' };
    }

    try {
        const { error: uploadError } = await supabase.storage
            .from('facturapro-files')
            .upload(filePath, Buffer.from(base64String, 'base64'), {
                contentType: `image/${fileExt}`
            });

        if (uploadError) {
            throw uploadError;
        }
        
        const { data } = supabase.storage
            .from('facturapro-files')
            .getPublicUrl(filePath);

        return { data: data.publicUrl };

    } catch (error: any) {
        console.error('Error al subir la imagen:', error);
        return { error: `No se pudo subir la imagen: ${error.message}` };
    }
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
    const supabase = createSupabaseServerClient();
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
    const supabase = createSupabaseServerClient();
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
