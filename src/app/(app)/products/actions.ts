
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export type ProductPayload = {
    code: string;
    description: string;
    price: number;
    igv_type: string;
    category?: string;
    costo_unitario?: number;
    stock?: number;
    box_units?: number;
    box_price?: number;
    tienda_id?: number;
};

// Obtener todos los productos
export async function getProducts() {
    // Usamos el cliente normal (anon key) para leer, respetando RLS si existiera para SELECT.
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('products')
            .select(`
                *,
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

// Crear un nuevo producto
export async function createProduct(productData: ProductPayload) {
    // Usamos service_role para saltarnos RLS, ya que la lógica de negocio (quién puede crear en qué tienda)
    // se valida en el frontend antes de llamar a esta acción.
    const supabase = createSupabaseServerClient(true); 
    try {
        const { error } = await supabase.from('products').insert([productData]);
        
        if (error) {
            console.error('Error creating product:', error);
            throw new Error(`Error al crear el producto: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

// Actualizar un producto
export async function updateProduct(id: number, productData: Partial<ProductPayload>) {
    // Usamos service_role para saltarnos RLS.
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('products')
            .update(productData)
            .eq('id', id);

        if (error) {
            console.error('Error updating product:', error);
            throw new Error(`Error al actualizar el producto: ${error.message}`);
        }

        revalidatePath('/products');
        return { success: true };
    } catch (error: any) {
        return { error: error.message };
    }
}

// Borrar un producto
export async function deleteProduct(id: number) {
    // Usamos service_role para saltarnos RLS.
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('products')
            .delete()
            .eq('id', id);

        if (error) {
            console.error('Error deleting product:', error);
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
    // Usamos service_role para el RPC.
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('adjust_product_stock', {
            p_product_id: productId,
            p_new_stock: newStock,
            p_reason: reason
        });
        
        if (error) {
             console.error('Error adjusting stock via RPC:', error);
             throw new Error(`Error en el RPC: ${error.message}`);
        }
        
        revalidatePath('/products');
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
