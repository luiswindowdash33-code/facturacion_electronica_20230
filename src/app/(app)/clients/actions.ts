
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

        // Buscar únicamente en la base de datos local
        const { data: localData, error: localError } = await supabase
            .from('clients')
            .select('name, num_doc, address')
            .eq('num_doc', numDoc)
            .single();

        if (localError) {
            if (localError.code === 'PGRST116') { // PGRST116: no rows found
                return { data: null, error: 'El cliente no se encuentra en la base de datos local. Por favor, regístrelo.' };
            }
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        // Si se encuentra, devolver los datos locales
        if (localData) {
            return { data: localData, error: null, source: 'local' };
        }

        // Si no se encuentra, simplemente se informa que no existe.
        return { data: null, error: 'Cliente no encontrado en la base de datos local.' };

    } catch (error: any) {
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
