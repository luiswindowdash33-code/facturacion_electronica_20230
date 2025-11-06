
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
            p_ubigeo: clientData.ubigeo, // Añadido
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
            p_ubigeo: clientData.ubigeo, // Añadido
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

        // 1. Buscar en la base de datos local
        const { data: localData, error: localError } = await supabase
            .from('clients')
            .select('name, num_doc, address, ubigeo')
            .eq('num_doc', numDoc)
            .single();

        if (localError && localError.code !== 'PGRST116') { // PGRST116: no rows found
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        if (localData) {
            return { data: localData, error: null, source: 'local' };
        }

        // 2. Si no se encuentra, consultar la API externa
        const apiResult = await queryRucDni(numDoc);
        if (apiResult.error || !apiResult.data) {
            return { data: null, error: apiResult.error || 'No se encontró en la base de datos local ni en el servicio externo.' };
        }

        const apiData = apiResult.data;
        const newClientData = {
            num_doc: apiData.numero_documento,
            name: apiData.razon_social,
            address: apiData.direccion,
            ubigeo: apiData.ubigeo,
            code: apiData.numero_documento, // Usar numDoc como código por defecto
            email: null,
            phone: null
        };

        // 3. Guardar el nuevo cliente en la base de datos (sin esperar a que termine)
        await createClient(newClientData);
        revalidatePath('/clients');
        
        return { data: newClientData, error: null, source: 'api' };

    } catch (error: any) {
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
