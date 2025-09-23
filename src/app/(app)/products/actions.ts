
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

// Crear un nuevo producto usando la función RPC y luego registrando el movimiento de inventario manualmente
export async function createProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient();
    try {
        const params = {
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
        };
        
        // Paso 1: Usar la función RPC para insertar el producto
        const { error: rpcError } = await supabase.rpc('create_product', {
            p_code: params.p_code,
            p_description: params.p_description,
            p_price: params.p_price,
            p_igv_type: params.p_igv_type,
            p_category: params.p_category,
            p_costo_unitario: params.p_costo_unitario,
            p_stock: params.p_stock,
            p_box_units: params.p_box_units,
            p_box_price: params.p_box_price,
            p_tienda_id: params.p_tienda_id,
        });

        if (rpcError) {
            console.error('Error creating product via RPC:', rpcError);
            throw new Error(`Error al crear el producto: ${rpcError.message}`);
        }
        
        // Paso 2: Buscar el producto recién creado para obtener su ID
        const { data: newProduct, error: findError } = await supabase
            .from('products')
            .select('id, costo_unitario')
            .eq('code', params.p_code)
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

        if (findError || !newProduct) {
            console.error(`Error al buscar el producto recién creado ${params.p_code}:`, findError);
            // El producto se creó, pero no podemos registrar el movimiento. Revalidamos y devolvemos éxito parcial.
            revalidatePath('/products');
            return { success: true, error: 'Producto creado, pero no se pudo registrar el movimiento inicial.' };
        }
        
        // Paso 3: Registrar explícitamente el movimiento inicial con cantidad 0
        const { error: movementError } = await supabase
            .from('inventory_movements')
            .insert({
                product_id: newProduct.id,
                quantity: 0, // LÓGICA CLAVE: Cantidad es CERO para el registro inicial
                movement_type: 'ajuste',
                related_invoice: 'Stock Inicial',
                stock_after_movement: params.p_stock, // El stock después del movimiento es el stock inicial
                costo_unitario_al_momento: newProduct.costo_unitario
            });
        
        if (movementError) {
             console.error(`Producto creado con ID ${newProduct.id}, pero falló el registro de movimiento inicial: ${movementError.message}`);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { success: true };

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

// Ajustar stock
export async function adjustStock(productId: number, newStock: number, reason: string) {
    const supabase = createSupabaseServerClient(); 
    try {
        // 1. Obtener el stock actual
        const { data: product, error: fetchError } = await supabase
            .from('products')
            .select('stock, costo_unitario')
            .eq('id', productId)
            .single();

        if (fetchError) throw new Error(`No se pudo encontrar el producto: ${fetchError.message}`);

        const oldStock = product.stock ?? 0;
        const quantityChange = newStock - oldStock;

        // 2. Actualizar el stock en la tabla de productos
        const { error: updateError } = await supabase
            .from('products')
            .update({ stock: newStock })
            .eq('id', productId);
        
        if (updateError) throw new Error(`Error al actualizar el stock del producto: ${updateError.message}`);

        // 3. Registrar el movimiento en el Kardex
        const { error: movementError } = await supabase
            .from('inventory_movements')
            .insert({
                product_id: productId,
                quantity: quantityChange,
                movement_type: 'ajuste',
                related_invoice: reason,
                stock_after_movement: newStock,
                costo_unitario_al_momento: product.costo_unitario
            });

        if (movementError) throw new Error(`Stock actualizado, pero error al registrar movimiento: ${movementError.message}`);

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
