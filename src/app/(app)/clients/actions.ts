
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";
import { queryRucDni } from "@/app/api/decolecta/actions";

export async function getClients() {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase
            .from('clients')
            .select('*')
            .order('id', { ascending: false });

        if (error) {
            console.error('Error fetching clients from Supabase:', error);
            return { data: [], error: `Error al obtener los clientes: ${error.message}` };
        }
        return { data: data || [], error: null };
    } catch (error: any) {
        console.error('Catch block error fetching clients:', error);
        return { data: [], error: `Ocurrió un error inesperado en el servidor.` };
    }
}

export async function createClient(clientData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('create_client', {
            p_address: clientData.address,
            p_code: clientData.code,
            p_email: clientData.email,
            p_name: clientData.name,
            p_num_doc: clientData.num_doc,
            p_phone: clientData.phone,
            p_ubigeo: null, 
        });
        
        if (error) throw error;
        revalidatePath('/clients');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating client via RPC:', error);
        return { error: `Error al crear el cliente: ${error.message}` };
    }
}

export async function updateClient(id: number, clientData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('update_client', {
            p_address: clientData.address,
            p_code: clientData.code,
            p_email: clientData.email,
            p_id: id,
            p_name: clientData.name,
            p_num_doc: clientData.num_doc,
            p_phone: clientData.phone,
            p_ubigeo: null,
        });

        if (error) throw error;
        revalidatePath('/clients');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating client via RPC:', error);
        return { error: `Error al actualizar el cliente: ${error.message}` };
    }
}

export async function deleteClient(id: number) {
    const supabase = createSupabaseServerClient();
    try {
        const { error } = await supabase.rpc('delete_client', { p_id: id });
        if (error) throw error;
        revalidatePath('/clients');
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting client via RPC:', error);
        return { error: `Error al eliminar el cliente: ${error.message}` };
    }
}

export async function findClientByDoc(numDoc: string) {
    const supabase = createSupabaseServerClient();
    try {
        if (!numDoc) return { data: null, error: 'Se requiere un número de documento.' };

        // 1. Buscar en la base de datos local.
        const { data: localData, error: localError } = await supabase
            .from('clients')
            .select('name, num_doc, address')
            .eq('num_doc', numDoc)
            .single();

        if (localError && localError.code !== 'PGRST116') {
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        if (localData) {
            return { data: localData, error: null, source: 'local' };
        }

        // 2. Si no se encuentra, consultar la API de Decolecta.
        const apiResult = await queryRucDni(numDoc);

        if (apiResult.error || !apiResult.data) {
            return { data: null, error: `No se encontró en la base de datos local. Búsqueda externa: ${apiResult.error || 'No encontrado.'}` };
        }

        // 3. Si la API tiene éxito, guardar el nuevo cliente en la BD local.
        try {
            const { error: createError } = await supabase.rpc('create_client', {
                p_address: apiResult.data.address,
                p_code: apiResult.data.num_doc, // Usar el num_doc como código inicial
                p_email: null,
                p_name: apiResult.data.name,
                p_num_doc: apiResult.data.num_doc,
                p_phone: null,
                p_ubigeo: null,
            });
            if (createError) {
                // Si falla (ej: ya existe por una condición de carrera), no es un error crítico.
                // Devolvemos los datos de la API pero con una advertencia.
                console.warn("Could not auto-save client after API query:", createError.message);
                return { data: apiResult.data, error: null, source: 'api', warning: "Cliente encontrado en API, pero no se pudo guardar localmente." };
            }
             revalidatePath('/clients');
        } catch (e) {
            // Manejar error en el RPC
             console.warn("RPC error on auto-save client:", e);
        }

        // Devolver los datos de la API.
        return { data: apiResult.data, error: null, source: 'api' };

    } catch (error: any) {
        console.error('Error en findClientByDoc:', error);
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
