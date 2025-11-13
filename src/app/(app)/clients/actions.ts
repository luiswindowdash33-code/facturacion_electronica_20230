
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
    const supabase = createSupabaseServerClient(true);
    try {
        const { data, error } = await supabase
            .from('clients')
            .select('code')
            .order('id', { ascending: false })
            .limit(1)
            .single();

        if (error && error.code !== 'PGRST116') { // PGRST116: no rows found
             throw new Error(`Error de base de datos: ${error.message}`);
        }

        if (!data) {
            // No hay clientes, empezar desde el primero.
            return { data: 'CL001', error: null };
        }

        const lastCode = data.code;
        const lastNumberMatch = lastCode.match(/\d+$/);
        
        if (!lastNumberMatch) {
            // Si el último código no tiene un número, no podemos generar el siguiente.
            // Esto es un caso de error de datos que debería ser manejado.
            // Por ahora, como fallback, empezamos de 1.
            return { data: 'CL001', error: null };
        }

        const lastNumber = parseInt(lastNumberMatch[0], 10);
        const nextNumber = lastNumber + 1;
        const nextCode = `CL${String(nextNumber).padStart(3, '0')}`;
        
        return { data: nextCode, error: null };

    } catch (error: any) {
        console.error('Error fetching next client code:', error);
        return { data: null, error: `No se pudo generar el código de cliente: ${error.message}` };
    }
}


export async function createClient(clientData: any) {
    const supabase = createSupabaseServerClient();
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
    const supabase = createSupabaseServerClient();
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
