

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
    new_image_data_url?: string | null;
    related_invoice?: string;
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
    const supabase = createSupabaseServerClient(true);
    try {
        let finalImageUrl = productData.url_imagen;
        if (productData.new_image_data_url) {
            const uploadResult = await uploadProductImage(productData.new_image_data_url, `${productData.code || 'product'}-${Date.now()}`);
            if (uploadResult.error) throw new Error(uploadResult.error);
            finalImageUrl = uploadResult.data;
        }

        // Primero, crear el producto con stock 0
        const { data: newProduct, error: createError } = await supabase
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
                stock: 0, // Inicia en 0
                unit_cod: productData.unit_cod,
                url_imagen: finalImageUrl
            })
            .select('id')
            .single();

        if (createError) {
             if (createError.message.includes('duplicate key value violates unique constraint')) {
                return { error: `El producto con el código '${productData.code}' ya existe en esta tienda.` };
            }
            throw new Error(`Error en la base de datos al crear: ${createError.message}`);
        }

        // Si se especificó un stock inicial, registrarlo como una "compra" inicial
        if (newProduct && productData.stock_inicial && productData.stock_inicial > 0) {
            const stockResult = await adjustStock(
                newProduct.id,
                productData.stock_inicial,
                'Stock Inicial',
                productData.costo_unitario // El costo de esta primera "compra" es el costo inicial
            );
            if (stockResult.error) {
                // Si el ajuste de stock falla, idealmente se debería revertir la creación del producto
                // Por simplicidad, solo notificamos el error.
                return { error: `Producto creado, pero falló el registro de stock inicial: ${stockResult.error}` };
            }
        }
        
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error en la función createManualProduct:', error);
        return { error: error.message };
    }
}


export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { data: existingProduct, error: fetchError } = await supabase
            .from('products')
            .select('url_imagen, costo_unitario, stock')
            .eq('id', id)
            .single();

        if (fetchError) {
            throw new Error(`No se pudo encontrar el producto para actualizar: ${fetchError.message}`);
        }
        const oldImageUrl = existingProduct?.url_imagen;
        const oldCost = existingProduct?.costo_unitario;

        let finalImageUrl = productData.url_imagen;
        
        if (productData.new_image_data_url) {
            const uploadResult = await uploadProductImage(productData.new_image_data_url, `${productData.code || 'product'}-${Date.now()}`);
            if (uploadResult.error) throw new Error(uploadResult.error);
            finalImageUrl = uploadResult.data; 
            
            if (oldImageUrl && oldImageUrl !== finalImageUrl) {
                const oldImageFileName = oldImageUrl.split('/').pop();
                if (oldImageFileName) {
                    await supabase.storage.from('facturapro-files').remove([`product-images/${oldImageFileName}`]);
                }
            }
        } else if (productData.url_imagen === null) {
             if (oldImageUrl) {
                const oldImageFileName = oldImageUrl.split('/').pop();
                if (oldImageFileName) {
                    await supabase.storage.from('facturapro-files').remove([`product-images/${oldImageFileName}`]);
                }
            }
            finalImageUrl = null;
        }

        const updateData: { [key: string]: any } = {
            code: productData.code,
            description: productData.description,
            price: productData.price,
            igv_type: productData.igv_type,
            category: productData.category,
            costo_unitario: productData.costo_unitario,
            tienda_id: productData.tienda_id,
            unit_cod: productData.unit_cod,
            box_units: productData.box_units,
            box_price: productData.box_price,
            url_imagen: finalImageUrl,
        };

        const { error: updateError } = await supabase
            .from('products')
            .update(updateData)
            .eq('id', id);

        if (updateError) {
            throw new Error(`Error al actualizar el producto en BD: ${updateError.message}`);
        }
        
        // Si el costo unitario ha cambiado y hay stock, registrar un ajuste para reflejar el cambio de valor.
        const newCost = productData.costo_unitario;
        if (typeof newCost === 'number' && newCost !== oldCost && existingProduct.stock && existingProduct.stock > 0) {
             await supabase
                .from('inventory_movements')
                .insert({
                    product_id: id,
                    movement_type: 'ajuste',
                    quantity: 0, // No cambia la cantidad, solo el valor
                    stock_after_movement: existingProduct.stock,
                    related_invoice: `Ajuste de costo manual (de ${oldCost} a ${newCost})`,
                    costo_unitario_al_momento: newCost,
                    tienda_id: productData.tienda_id
                });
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
    const supabase = createSupabaseServerClient(true);
    
    // Iniciar transacción
    const { data: trx, error: trxError } = await supabase.rpc('get_new_trx');
    if (trxError) return { error: `No se pudo iniciar la transacción: ${trxError.message}` };
    
    try {
        // 1. Obtener el estado actual del producto
        const { data: currentProduct, error: fetchError } = await supabase
            .from('products')
            .select('stock, costo_unitario, tienda_id')
            .eq('id', productId)
            .single();

        if (fetchError) throw new Error(`No se pudo encontrar el producto: ${fetchError.message}`);
        
        const currentStock = currentProduct.stock || 0;
        const currentCost = currentProduct.costo_unitario || 0;
        
        const newTotalStock = currentStock + quantityChange;

        if (newTotalStock < 0) {
            throw new Error('El stock no puede ser negativo.');
        }

        let finalCost = currentCost;

        // 2. Si es una compra (entrada de stock), calcular el costo promedio ponderado
        if (quantityChange > 0 && typeof newUnitCost === 'number') {
            const currentInventoryValue = currentStock * currentCost;
            const purchaseValue = quantityChange * newUnitCost;
            
            if (newTotalStock > 0) {
                finalCost = (currentInventoryValue + purchaseValue) / newTotalStock;
            } else {
                finalCost = newUnitCost; // Si el stock era 0, el nuevo costo es el de la compra
            }
        }
        // Para salidas (ventas, ajustes negativos), el costo unitario del producto no cambia en este paso.

        // 3. Insertar el movimiento en el Kardex
        const { error: movementError } = await supabase
            .from('inventory_movements')
            .insert({
                product_id: productId,
                movement_type: quantityChange > 0 ? (reason === 'Stock Inicial' ? 'stock_inicial' : 'compra') : (reason.startsWith('Ajuste') ? 'ajuste' : 'venta'),
                quantity: quantityChange,
                stock_after_movement: newTotalStock,
                related_invoice: reason,
                costo_unitario_al_momento: (quantityChange > 0 && newUnitCost) ? newUnitCost : currentCost, // El costo del movimiento es el de la compra o el que ya tenía
                tienda_id: currentProduct.tienda_id
            });

        if (movementError) throw new Error(`Error al registrar el movimiento: ${movementError.message}`);

        // 4. Actualizar la tabla de productos con el nuevo stock y el nuevo costo promedio ponderado
        const { error: updateError } = await supabase
            .from('products')
            .update({
                stock: newTotalStock,
                costo_unitario: finalCost
            })
            .eq('id', productId);
        
        if (updateError) throw new Error(`Error al actualizar el producto: ${updateError.message}`);
        
        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

    } catch (error: any) {
        console.error('Error en adjustStock:', error.message);
        return { error: `Error al ajustar el stock: ${error.message}` };
    }
}


export async function bulkUpsertProducts(compras: any[], detalle: any[]) {
    const supabase = createSupabaseServerClient(true);
    const results = [];
    let lastGeneratedCodeNum = -1;

    for (const compra of compras) {
        try {
            const { data, error } = await supabase
                .from('facturacion_compras')
                .upsert({
                    serie_correlativo: compra.factura_serie_correlativo,
                    proveedor_ruc: compra.proveedor_ruc,
                    proveedor_razon_social: compra.proveedor_razon_social,
                    fecha_emision: compra.fecha_factura,
                    subtotal: compra.subtotal,
                    igv: compra.igv,
                    total: compra.total,
                    tienda_id: compra.tienda_id
                }, { onConflict: 'serie_correlativo' })
                .select()
                .single();

            if (error) throw error;
            results.push({ identifier: compra.factura_serie_correlativo, status: 'SUCCESS', message: 'Cabecera de compra registrada/actualizada.' });

        } catch (e: any) {
            console.error(`Error procesando la compra ${compra.factura_serie_correlativo}:`, e);
            results.push({ identifier: compra.factura_serie_correlativo, status: 'ERROR', message: `Error en cabecera: ${e.message}` });
        }
    }

    for (const product of detalle) {
        try {
            let existingProduct: { id: number; code: string; } | null = null;
            let finalCode = product.codigo ? String(product.codigo).trim() : '';

            const tienda_id = product.tienda_id;
            if(!tienda_id) throw new Error(`El producto ${product.descripcion} no tiene un ID de tienda asignado en el Excel.`);

            if (!finalCode) {
                const { data: foundByDesc, error: findByDescError } = await supabase.from('products').select('id, code').eq('description', product.descripcion).eq('tienda_id', tienda_id).single();
                if (findByDescError && findByDescError.code !== 'PGRST116') throw findByDescError;
                if (foundByDesc) {
                    existingProduct = foundByDesc;
                    finalCode = foundByDesc.code;
                } else {
                    if (lastGeneratedCodeNum === -1) {
                        const { data: nextCodeData } = await getNextProductCode();
                        if (!nextCodeData) throw new Error('No se pudo generar un nuevo código de producto.');
                        lastGeneratedCodeNum = parseInt(nextCodeData.replace('P', ''), 10);
                    } else { lastGeneratedCodeNum++; }
                    finalCode = `P${String(lastGeneratedCodeNum).padStart(3, '0')}`;
                }
            } else {
                 const { data: foundByCode, error: findByCodeError } = await supabase.from('products').select('id, code').eq('code', finalCode).eq('tienda_id', tienda_id).single();
                 if (findByCodeError && findByCodeError.code !== 'PGRST116') throw findByCodeError;
                 existingProduct = foundByCode;
            }

            if (existingProduct) { 
                const updateResult = await updateProduct(existingProduct.id, {
                    code: finalCode, description: product.descripcion, price: product.precio_venta,
                    igv_type: product.tipo_afectacion_igv, category: product.categoria,
                    costo_unitario: product.costo_unitario, 
                    box_units: product.unidades_2 || null,
                    box_price: product.precio_2 || null, 
                    tienda_id: tienda_id, 
                    unit_cod: product.unidad_medida || 'NIU',
                    url_imagen: null, // No se carga desde excel
                });
                if (updateResult.error) throw new Error(updateResult.error);
                
                if (product.stock && product.stock > 0) {
                    const stockResult = await adjustStock(existingProduct.id, product.stock, product.factura_serie_correlativo, product.costo_unitario);
                    if (stockResult.error) throw new Error(stockResult.error);
                }
                results.push({ identifier: `Producto: ${product.descripcion}`, status: 'SUCCESS', message: 'Producto actualizado y stock añadido.' });
            } else { 
                const createResult = await createManualProduct({
                    code: finalCode, 
                    description: product.descripcion, 
                    price: product.precio_venta,
                    igv_type: product.tipo_afectacion_igv || 'Gravado - Operación Onerosa',
                    category: product.categoria, 
                    costo_unitario: product.costo_unitario,
                    box_units: product.unidades_2 || null, 
                    box_price: product.precio_2 || null,
                    tienda_id: tienda_id, 
                    stock_inicial: product.stock,
                    unit_cod: product.unidad_medida || 'NIU', 
                    url_imagen: null, 
                    related_invoice: product.factura_serie_correlativo
                });
                
                if (createResult.error) throw new Error(createResult.error);
                results.push({ identifier: `Producto: ${product.descripcion}`, status: 'SUCCESS', message: 'Producto nuevo creado y stock añadido.' });
            }
        } catch (e: any) {
            console.error(`Error procesando el detalle de producto ${product.descripcion}:`, e);
            results.push({ identifier: `Producto: ${product.descripcion}`, status: 'ERROR', message: e.message });
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    return { data: results, error: null };
}

export async function uploadProductImage(fileDataUrl: string, fileName: string): Promise<{ data?: string, error?: string }> {
    const supabase = createSupabaseServerClient(true);
    
    const mimeTypeMatch = fileDataUrl.match(/^data:(image\/[a-z]+);base64,/);
    const fileExt = mimeTypeMatch ? mimeTypeMatch[1].split('/')[1] : (fileName.split('.').pop() || 'png');
    
    const newFileName = `${Date.now()}.${fileExt}`;
    const filePath = `product-images/${newFileName}`;
    
    const base64String = fileDataUrl.split(',')[1];
    if (!base64String) {
        return { error: 'Formato de imagen no válido (no es data URL base64).' };
    }

    try {
        const buffer = Buffer.from(base64String, 'base64');

        const { error: uploadError } = await supabase.storage
            .from('facturapro-files')
            .upload(filePath, buffer, {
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
