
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
    const supabase = createSupabaseServerClient(true); // Usar service key para saltar RLS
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

// Crear un nuevo producto usando la función RPC
export async function createProduct(productData: ProductPayload) {
    const supabase = createSupabaseServerClient(true); // Usar service key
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
        
        // Llamada a RPC para crear el producto y obtener su ID
        const { data: newProductId, error } = await supabase.rpc('create_product', params);

        if (error) {
            console.error('Error creating product via RPC:', error);
            throw new Error(`Error al crear el producto: ${error.message}`);
        }
        
        // Registrar el movimiento inicial solo si hay stock inicial
        if (params.p_stock > 0) {
            const { error: movementError } = await supabase
                .from('inventory_movements')
                .insert({
                    product_id: newProductId,
                    quantity: params.p_stock,
                    movement_type: 'compra',
                    related_invoice: 'Carga inicial',
                    stock_after_movement: params.p_stock,
                    costo_unitario_al_momento: params.p_costo_unitario
                });
            
            if (movementError) {
                console.error(`Producto creado con ID ${newProductId}, pero falló el registro de movimiento inicial: ${movementError.message}`);
            }
        }

        revalidatePath('/products');
        return { success: true };

    } catch (error: any) {
        console.error('Error in createProduct function:', error);
        return { error: error.message };
    }
}


// Actualizar un producto via RPC
export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    const supabase = createSupabaseServerClient(true); // Usar service key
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
    const supabase = createSupabaseServerClient(true); // Usar service key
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

// Ajustar stock (para compras y correcciones)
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

// Carga masiva de productos (Crear o Actualizar)
export async function bulkUpsertProducts(products: any[]) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { data, error } = await supabase.rpc('bulk_upsert_products', { p_products: products });
        
        if (error) {
            console.error('Error en RPC bulk_upsert_products:', error);
            throw new Error(error.message);
        }

        revalidatePath('/products');
        revalidatePath('/reports/inventory-movements');
        return { data: data };

    } catch (error: any) {
        return { error: `Error en la carga masiva: ${error.message}` };
    }
}

// Obtener todas las tiendas para el formulario
export async function getBranchesForForm() {
  const supabase = createSupabaseServerClient(true);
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
