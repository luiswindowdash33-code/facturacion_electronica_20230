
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
            p_box_price: productData.box_price,
            p_box_units: productData.box_units,
            p_category: productData.category,
            p_code: productData.code,
            p_description: productData.description,
            p_igv_type: productData.igv_type,
            p_price: productData.price,
            p_costo_unitario: 0, // Se inicializa en 0
            p_stock: 0 // Se inicializa en 0
        });

        if (error) throw error;
        revalidatePath('/products');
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
    code: string;
    description: string;
    costo_unitario: number;
    cantidad: number;
    price: number;
    igv_type: string;
    category: string | null;
    box_price: number | null;
    box_units: number | null;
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
                .eq('code', product.code)
                .single();

            if (findError && findError.code !== 'PGRST116') {
                throw new Error(`Buscando producto ${product.code}: ${findError.message}`);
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
                    throw new Error(`Ajustando stock para ${product.code}: ${adjustError.message}`);
                }
                updatedCount++;
            } else {
                // 2.B. Product is new -> Create product via RPC, then adjust stock
                 const { error: createError } = await supabase.rpc('create_product', {
                    p_code: product.code,
                    p_description: product.description,
                    p_price: product.price,
                    p_igv_type: product.igv_type,
                    p_category: product.category,
                    p_box_price: product.box_price,
                    p_box_units: product.box_units,
                    p_costo_unitario: 0,
                    p_stock: 0
                });

                if (createError) {
                    throw new Error(`Creando producto ${product.code}: ${createError.message}`);
                }
                
                // We need to fetch the newly created product to get its ID
                 const { data: newProduct, error: fetchNewError } = await supabase
                    .from('products')
                    .select('id')
                    .eq('code', product.code)
                    .single();

                if (fetchNewError || !newProduct) {
                    throw new Error(`No se pudo obtener el ID del nuevo producto ${product.code}.`);
                }


                // Adjust stock for the new product
                const { error: adjustNewError } = await supabase.rpc('adjust_product_stock', {
                    p_product_id: newProduct.id,
                    p_quantity: product.cantidad,
                    p_movement_type: 'compra',
                    p_reason: 'Carga Masiva Excel',
                    p_new_cost: product.costo_unitario
                });

                if (adjustNewError) {
                    // Attempt to clean up the created product if stock adjustment fails
                    await supabase.from('products').delete().eq('id', newProduct.id);
                    throw new Error(`Ajustando stock para nuevo producto ${product.code}: ${adjustNewError.message}`);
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
