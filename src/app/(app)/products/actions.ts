
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

// Acción para OBTENER productos. Usa la clave pública (anon) y respeta la seguridad a nivel de fila si está activa.
export async function getProducts() {
    // Usamos el cliente normal (anon key) para leer, que debería estar sujeto a RLS.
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


// Acción para CREAR un producto. Usa la clave de servicio para saltar las políticas RLS.
export async function createProduct(productData: any) {
    // Usamos la clave de servicio para tener privilegios de administrador y evitar problemas de RLS.
    const supabase = createSupabaseServerClient(true);
    try {
        const { price, costo_unitario, stock, box_units, box_price, ...restOfData } = productData;
        
        const newProduct = {
            ...restOfData,
            price: parseFloat(String(price)) || 0,
            costo_unitario: costo_unitario === '' || costo_unitario === null ? 0 : parseFloat(String(costo_unitario)),
            stock: stock === '' || stock === null ? 0 : parseInt(String(stock), 10),
            box_units: box_units === '' || box_units === null ? null : parseInt(String(box_units), 10),
            box_price: box_price === '' || box_price === null ? null : parseFloat(String(box_price)),
        };

        const { data: insertedData, error } = await supabase
            .from('products')
            .insert(newProduct)
            .select()
            .single();

        if (error) throw error;
        
        // Registrar el movimiento inicial en el Kardex. Esto asume que tienes una función RPC 'adjust_product_stock'.
        const { error: adjustError } = await supabase.rpc('adjust_product_stock', {
            p_product_id: insertedData.id,
            p_quantity: 0, 
            p_movement_type: 'compra',
            p_reason: 'Stock Inicial (Creación)',
            p_new_cost: null
        });

        if (adjustError) {
            console.error(`Error al registrar en Kardex para nuevo producto ${insertedData.code}: ${adjustError.message}`);
            // No se relanza el error para que la creación del producto no falle si el kardex falla.
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating product:', error);
        // Devuelve un mensaje de error genérico para el usuario.
        return { error: `Error al crear el producto: ${error.message}` };
    }
}

// Acción para ACTUALIZAR un producto. Usa la clave de servicio para saltar las políticas RLS.
export async function updateProduct(id: number, productData: any) {
    const supabase = createSupabaseServerClient(true);
    try {
        // Separamos los campos que no se actualizan en esta acción.
        const { costo_unitario, stock, ...restOfData } = productData;
        
        const { error } = await supabase
            .from('products')
            .update({
                box_price: restOfData.box_price === '' ? null : parseFloat(String(restOfData.box_price)),
                box_units: restOfData.box_units === '' ? null : parseInt(String(restOfData.box_units)),
                category: restOfData.category,
                code: restOfData.code,
                description: restOfData.description,
                igv_type: restOfData.igv_type,
                price: parseFloat(String(restOfData.price)) || 0,
            })
            .eq('id', id);

        if (error) throw error;
        revalidatePath('/products');
        return { success: true };

    } catch (error: any)
    {
        console.error('Error updating product:', error);
        return { error: `Error al actualizar el producto: ${error.message}` };
    }
}

// Acción para BORRAR un producto. Usa la clave de servicio para saltar las políticas RLS.
export async function deleteProduct(id: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('products')
            .delete()
            .eq('id', id);
            
        if (error) throw error;
        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting product:', error);
        return { error: `Error al eliminar el producto: ${error.message}` };
    }
}


// --- OTRAS FUNCIONES ---

export async function adjustStock(productId: number, quantity: number, movementType: 'compra' | 'ajuste', reason: string, newCost: number | null) {
    const supabase = createSupabaseServerClient(true); // Usar service key para ajustes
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
    tienda_id: number; // Añadimos tienda_id
}

export async function bulkCreateOrUpdateProducts(products: ProductRow[]) {
    const supabase = createSupabaseServerClient(true); // Usar service key para operaciones masivas
    let createdCount = 0;
    let updatedCount = 0;
    const errors: string[] = [];

    for (const product of products) {
        try {
            const { data: existingProduct, error: findError } = await supabase
                .from('products')
                .select('id, code')
                .eq('code', product.código)
                .single();

            if (findError && findError.code !== 'PGRST116') {
                throw new Error(`Buscando producto ${product.código}: ${findError.message}`);
            }

            if (existingProduct) {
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
                 const { data: newProductData, error: createError } = await supabase.from('products').insert({
                    code: product.código,
                    description: product.descripción,
                    price: product.precio,
                    igv_type: product.afectacion_igv,
                    category: product.categoria,
                    box_price: product.precio_caja,
                    box_units: product.unidades_caja,
                    costo_unitario: product.costo_unitario,
                    stock: product.cantidad,
                    tienda_id: product.tienda_id // Aseguramos que se asigne la tienda
                 }).select().single();

                if (createError) {
                    throw new Error(`Creando producto ${product.código}: ${createError.message}`);
                }

                const { error: adjustNewError } = await supabase.rpc('adjust_product_stock', {
                    p_product_id: newProductData.id,
                    p_quantity: 0,
                    p_movement_type: 'compra',
                    p_reason: 'Carga Masiva Excel (Creación)',
                    p_new_cost: null
                });

                if (adjustNewError) {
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

    return { createdCount, updatedCount, errors, totalCount: products.length };
}
