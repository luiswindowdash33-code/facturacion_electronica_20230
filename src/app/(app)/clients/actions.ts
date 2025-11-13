
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";
import { queryRucDni } from "@/app/api/factiliza/actions";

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

export async function getNextClientCode() {
    const supabase = createSupabaseServerClient();
    try {
        // 1. Obtener todos los códigos de cliente.
        const { data: allClients, error: fetchError } = await supabase
            .from('clients')
            .select('code');

        if (fetchError) {
            throw new Error(`Error de base de datos: ${fetchError.message}`);
        }

        if (!allClients || allClients.length === 0) {
            // Si no hay clientes, empezamos desde el primero.
            return { data: 'CL001', error: null };
        }

        // 2. Extraer los números de los códigos que coinciden con el patrón "CL" seguido de dígitos.
        const codeNumbers = allClients
            .map(client => {
                const match = client.code.match(/^CL(\d+)$/);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(num => num > 0);

        // 3. Encontrar el número más alto.
        const lastNumber = codeNumbers.length > 0 ? Math.max(...codeNumbers) : 0;

        // 4. Generar el siguiente código.
        const nextNumber = lastNumber + 1;
        const nextCode = `CL${String(nextNumber).padStart(3, '0')}`;
        
        return { data: nextCode, error: null };

    } catch (error: any) {
        console.error('Error fetching next client code:', error);
        return { data: null, error: `No se pudo generar el código de cliente: ${error.message}` };
    }
}


export async function createClient(clientData: any) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('create_client', {
            p_code: clientData.code,
            p_num_doc: clientData.num_doc,
            p_name: clientData.name,
            p_email: clientData.email,
            p_phone: clientData.phone,
            p_address: clientData.address,
            p_ubigeo: clientData.ubigeo,
        });
        
        if (error) {
             if (error.message.includes('ya existe')) {
                return { error: `El cliente con el documento '${clientData.num_doc}' ya está registrado.` };
            }
            throw error;
        }
        revalidatePath('/clients');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating client via RPC:', error);
        return { error: `Error al crear el cliente: ${error.message}` };
    }
}

export async function updateClient(id: number, clientData: any) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.rpc('update_client', {
            p_id: id,
            p_code: clientData.code,
            p_num_doc: clientData.num_doc,
            p_name: clientData.name,
            p_email: clientData.email,
            p_phone: clientData.phone,
            p_address: clientData.address,
            p_ubigeo: clientData.ubigeo,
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
    const supabase = createSupabaseServerClient(true);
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
            .select('id, code, name, num_doc, address, ubigeo')
            .eq('num_doc', numDoc)
            .single();

        if (localError && localError.code !== 'PGRST116') { // PGRST116 = no rows found
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        if (localData) {
            return { data: { ...localData, ubigeo: localData.ubigeo || null }, error: null, source: 'local' };
        }
        
        // 2. Si no se encuentra, consultar la API externa (Factiliza)
        const apiResult = await queryRucDni(numDoc);
        if (apiResult.error || !apiResult.data) {
             return { data: null, error: apiResult.error || 'No se encontró el documento en el servicio externo.' };
        }

        // 3. No intentamos guardar el cliente, solo devolvemos los datos
        return { data: { ...apiResult.data, id: undefined, code: undefined }, error: null, source: 'api' };

    } catch (error: any) {
        console.error('Error en findClientByDoc:', error);
        return { data: null, error: `Error del servidor: ${error.message}` };
    }
}
