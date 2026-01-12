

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
    box_units?: number | null;
    box_price?: number | null;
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
            p_unit_cod: productData.unit_cod,
            p_url_imagen: productData.url_imagen,
            p_box_units: productData.box_units,
            p_box_price: productData.box_price,
        });

        if (error) {
            console.error('Error al llamar a RPC create_product_with_stock:', error);
            if (error.message.includes('duplicate key value violates unique constraint')) {
                return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
            }
            throw new Error(`Error en la base de datos: ${error.message}`);
        }
        
        return { success: true };

    } catch (error: any) {
        console.error('Error en la función createManualProduct:', error);
        return { error: error.message };
    }
}


export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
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
            let existingProduct: { id: number; code: string; } | null = null;
            let finalCode = product.code ? String(product.code).trim() : '';

            // --- INICIO DE NUEVA LÓGICA ---
            if (!finalCode) {
                // 1. Si no hay código, buscar por descripción exacta en la misma tienda.
                const { data: foundByDesc, error: findByDescError } = await supabase
                    .from('products')
                    .select('id, code')
                    .eq('description', product.description)
                    .eq('tienda_id', product.tienda_id)
                    .single();
                
                if (findByDescError && findByDescError.code !== 'PGRST116') { // PGRST116 = no rows found
                    throw findByDescError;
                }

                if (foundByDesc) {
                    // Si se encuentra, usamos ese producto para la actualización.
                    existingProduct = foundByDesc;
                    finalCode = foundByDesc.code;
                } else {
                    // Si no se encuentra, generamos un código nuevo.
                    if (lastGeneratedCodeNum === -1) {
                        const { data: nextCodeData } = await getNextProductCode();
                        if (!nextCodeData) throw new Error('No se pudo generar un nuevo código de producto.');
                        lastGeneratedCodeNum = parseInt(nextCodeData.replace('P', ''), 10);
                    } else {
                        lastGeneratedCodeNum++;
                    }
                    finalCode = `P${String(lastGeneratedCodeNum).padStart(3, '0')}`;
                }
            } else {
                // Si hay un código, buscar por ese código para ver si existe.
                 const { data: foundByCode, error: findByCodeError } = await supabase
                    .from('products')
                    .select('id, code')
                    .eq('code', finalCode)
                    .eq('tienda_id', product.tienda_id)
                    .single();
                
                if (findByCodeError && findByCodeError.code !== 'PGRST116') {
                    throw findByCodeError;
                }
                existingProduct = foundByCode;
            }
            // --- FIN DE NUEVA LÓGICA ---

            if (existingProduct) {
                // --- Lógica de ACTUALIZACIÓN ---
                const updateResult = await updateProduct(existingProduct.id, {
                    code: finalCode,
                    description: product.description,
                    price: product.price,
                    igv_type: product.igv_type,
                    category: product.category,
                    costo_unitario: product.costo_unitario,
                    box_units: product.box_units,
                    box_price: product.box_price,
                    tienda_id: product.tienda_id,
                    unit_cod: product.unit_cod || 'NIU',
                    url_imagen: product.url_imagen || null,
                });

                if (updateResult.error) throw new Error(updateResult.error);
                
                if (product.stock_change && product.stock_change !== 0) {
                    // Cambiamos el motivo a "Compra por carga masiva" para reflejar que es un re-stock.
                    const stockResult = await adjustStock(existingProduct.id, product.stock_change, 'Compra por carga masiva', product.costo_unitario);
                    if (stockResult.error) throw new Error(stockResult.error);
                }

                results.push({ upserted_code: finalCode, status: 'UPDATED', message: 'Producto actualizado y stock ajustado.' });

            } else {
                // --- Lógica de CREACIÓN ---
                const { error: createError } = await supabase.rpc('create_product_with_stock', {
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
                    p_url_imagen: product.url_imagen || null,
                });
                if (createError) throw createError;
                results.push({ upserted_code: finalCode, status: 'CREATED', message: 'Producto creado exitosamente.' });
            }

        } catch (e: any) {
            console.error(`Error procesando el producto ${product.code || product.description}:`, e);
            results.push({ upserted_code: product.code || product.description, status: 'ERROR', message: e.message });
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
        const buffer = Buffer.from(base64String, 'base64');

        const { error: uploadError } = await supabase.storage
            .from('facturapro-files')
            .upload(filePath, buffer, {
                contentType: `image/${fileExt || 'png'}`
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


    