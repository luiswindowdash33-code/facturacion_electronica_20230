
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getProducts() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select('*')
            .order('id', { ascending: false });

        if (error) {
            console.error('Error fetching products from Supabase:', error);
            return { data: [], error: `Error al obtener los productos: ${error.message}` };
        }
        return { data: data || [], error: null };
    } catch (error: any) {
        console.error('Catch block error fetching products:', error);
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}


export async function createProduct(productData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('create_product', {
            p_code: productData.code,
            p_description: productData.description,
            p_price: productData.price,
            p_igv_type: productData.igv_type,
            p_category: productData.category,
            p_box_price: productData.box_price,
            p_box_units: productData.box_units,
            p_costo_unitario: productData.costo_unitario, // Se pasa el costo del formulario
            p_stock: productData.stock // Se pasa el stock del formulario
        });

        if (error) throw error;
        
        // Registrar en Kardex. Se necesita el ID del producto recién creado.
        const { data: newProduct, error: fetchNewError } = await supabase
            .from('products')
            .select('id')
            .eq('code', productData.code)
            .single();

        if (fetchNewError || !newProduct) {
            throw new Error(`No se pudo obtener el ID del nuevo producto ${productData.code} para registrar en Kardex.`);
        }
        
        // Registramos el movimiento inicial en el Kardex.
        // La cantidad del movimiento es 0 porque el stock ya se estableció.
        // Esto solo crea el "saldo inicial".
        const { error: adjustError } = await supabase.rpc('adjust_product_stock', {
            p_product_id: newProduct.id,
            p_quantity: 0,
            p_movement_type: 'compra',
            p_reason: 'Stock Inicial (Creación)',
            p_new_cost: null // El costo ya se estableció al crear el producto
        });

        if (adjustError) {
             // Esto no es ideal, pero no debería detener el flujo. El producto se creó.
            console.error(`Error al registrar en Kardex para nuevo producto ${productData.code}: ${adjustError.message}`);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating product:', error);
        return { error: `Error al crear el producto: ${error.message}` };
    }
}

export async function updateProduct(id: number, productData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('update_product', {
            p_id: id,
            p_box_price: productData.box_price,
            p_box_units: productData.box_units,
            p_category: productData.category,
            p_code: productData.code,
            p_description: productData.description,
            p_igv_type: productData.igv_type,
            p_price: productData.price
            // costo_unitario y stock no se actualizan aquí
        });

        if (error) throw error;
        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating product:', error);
        return { error: `Error al actualizar el producto: ${error.message}` };
    }
}

export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('delete_product', { p_id: id });
        if (error) throw error;
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting product:', error);
        return { error: `Error al eliminar el producto: ${error.message}` };
    }
}

export async function adjustStock(productId: number, quantity: number, movementType: 'compra' | 'ajuste', reason: string, newCost: number | null) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('adjust_product_stock', {
            p_product_id: productId,
            p_quantity: quantity,
            p_movement_type: movementType,
            p_reason: reason,
            p_new_cost: newCost
        });
        if (error) throw error;
        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        revalidatePath('/reports/inventory-report');
        return { success: true };
    } catch (error: any) {
        console.error('Error adjusting stock:', error);
        return { error: `Error al ajustar el stock: ${error.message}` };
    }
}

export async function downloadExcelTemplate() {
    const xlsx = await import('xlsx');
    const headers = [
        "código", "descripción", "costo_unitario", "cantidad", 
        "precio", "afectacion_igv", "categoria", "precio_caja", "unidades_caja"
    ];
    const ws = xlsx.utils.aoa_to_sheet([headers]);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, "Plantilla");
    const buf = xlsx.write(wb, { type: "buffer", bookType: "xlsx" });
    return Buffer.from(buf).toString('base64');
}

type ProductRow = {
    código: string;
    descripción: string;
    costo_unitario: number;
    cantidad: number;
    precio: number;
    afectacion_igv: string;
    categoria: string | null;
    precio_caja: number | null;
    unidades_caja: number | null;
}

export async function bulkCreateOrUpdateProducts(products: ProductRow[]) {
    const supabase = createSupabaseServerClient();
    let createdCount = 0;
    let updatedCount = 0;
    const errors: string[] = [];

    for (const product of products) {
        try {
            // 1. Check if product exists by code
            const { data: existingProduct, error: findError } = await supabase
                .from('products')
                .select('id, code')
                .eq('code', product.código)
                .single();

            if (findError && findError.code !== 'PGRST116') {
                throw new Error(`Buscando producto ${product.código}: ${findError.message}`);
            }

            if (existingProduct) {
                // 2.A. Product exists -> Adjust stock (compra)
                const { error: adjustError } = await supabase.rpc('adjust_product_stock', {
                    p_product_id: existingProduct.id,
                    p_quantity: product.cantidad,
                    p_movement_type: 'compra',
                    p_reason: 'Carga Masiva Excel',
                    p_new_cost: product.costo_unitario
                });

                if (adjustError) {
                    throw new Error(`Ajustando stock para ${product.código}: ${adjustError.message}`);
                }
                updatedCount++;
            } else {
                // 2.B. Product is new -> Create product via RPC, then adjust stock
                 const { error: createError } = await supabase.rpc('create_product', {
                    p_code: product.código,
                    p_description: product.descripción,
                    p_price: product.precio,
                    p_igv_type: product.afectacion_igv,
                    p_category: product.categoria,
                    p_box_price: product.precio_caja,
                    p_box_units: product.unidades_caja,
                    p_costo_unitario: product.costo_unitario, // Se establece el costo inicial
                    p_stock: product.cantidad // Se establece el stock inicial
                });

                if (createError) {
                    throw new Error(`Creando producto ${product.código}: ${createError.message}`);
                }
                
                // We need to fetch the newly created product to get its ID for the Kardex
                 const { data: newProduct, error: fetchNewError } = await supabase
                    .from('products')
                    .select('id')
                    .eq('code', product.código)
                    .single();

                if (fetchNewError || !newProduct) {
                    throw new Error(`No se pudo obtener el ID del nuevo producto ${product.código}.`);
                }


                // Add to Kardex
                const { error: adjustNewError } = await supabase.rpc('adjust_product_stock', {
                    p_product_id: newProduct.id,
                    p_quantity: 0, // La cantidad ya se estableció, solo registramos el movimiento
                    p_movement_type: 'compra',
                    p_reason: 'Carga Masiva Excel (Creación)',
                    p_new_cost: null // El costo ya se estableció
                });

                if (adjustNewError) {
                    // This is not ideal, but we log it. The product was created.
                    console.error(`Error al registrar en Kardex para nuevo producto ${product.código}: ${adjustNewError.message}`);
                }
                createdCount++;
            }

        } catch (e: any) {
            errors.push(e.message);
        }
    }

    revalidatePath('/products');
    revalidatePath('/reports/inventory-movements');
    revalidatePath('/reports/inventory-report');

    return {
        createdCount,
        updatedCount,
        errors,
        totalCount: products.length
    };
}
