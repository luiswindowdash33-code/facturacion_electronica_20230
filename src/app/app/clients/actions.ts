
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export async function getClients(tiendaId?: number) {
    const supabase = createSupabaseServerClient();
    try {
        let query = supabase.from('clients').select('*');
        
        // Filtramos por tienda_id si se proporciona uno
        if (tiendaId) {
            query = query.eq('tienda_id', tiendaId);
        }

        const { data, error } = await query.order('id', { ascending: false });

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
        const { data: allClients, error: fetchError } = await supabase
            .from('clients')
            .select('code');

        if (fetchError) {
            throw new Error(`Error de base de datos: ${fetchError.message}`);
        }

        if (!allClients || allClients.length === 0) {
            return { data: 'CL001', error: null };
        }

        const codeNumbers = allClients
            .map(client => {
                const match = client.code.match(/^CL(\d+)$/);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(num => num > 0);

        const lastNumber = codeNumbers.length > 0 ? Math.max(...codeNumbers) : 0;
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
        const { error } = await supabase
            .from('clients')
            .insert({
                code: clientData.code,
                num_doc: clientData.num_doc,
                name: clientData.name,
                email: clientData.email,
                phone: clientData.phone,
                address: clientData.address,
                ubigeo: clientData.ubigeo,
                tienda_id: clientData.tienda_id
            });
        
        if (error) {
             if (error.message.includes('duplicate key')) {
                return { error: `El cliente con el documento '${clientData.num_doc}' ya está registrado.` };
            }
            throw error;
        }
        revalidatePath('/clients');
        return { success: true };

    } catch (error: any) {
        console.error('Error creating client:', error);
        return { error: `Error al crear el cliente: ${error.message}` };
    }
}

export async function updateClient(id: number, clientData: any) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('clients')
            .update({
                code: clientData.code,
                num_doc: clientData.num_doc,
                name: clientData.name,
                email: clientData.email,
                phone: clientData.phone,
                address: clientData.address,
                ubigeo: clientData.ubigeo,
                tienda_id: clientData.tienda_id
            })
            .eq('id', id);

        if (error) throw error;
        revalidatePath('/clients');
        return { success: true };

    } catch (error: any) {
        console.error('Error updating client:', error);
        return { error: `Error al actualizar el cliente: ${error.message}` };
    }
}

export async function deleteClient(id: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase.from('clients').delete().eq('id', id);
        if (error) throw error;
        revalidatePath('/clients');
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting client:', error);
        return { error: `Error al eliminar el cliente: ${error.message}` };
    }
}

export async function findClientByDoc(numDoc: string, tiendaId?: number) {
    const supabase = createSupabaseServerClient();
    try {
        if (!numDoc) return { data: null, error: 'Se requiere un número de documento.' };

        let query = supabase
            .from('clients')
            .select('id, code, name, num_doc, address, ubigeo, email, phone')
            .eq('num_doc', numDoc);

        if (tiendaId) {
            query = query.eq('tienda_id', tiendaId);
        }

        const { data: localData, error: localError } = await query.maybeSingle();

        if (localError) {
            console.error('Supabase error finding client:', localError);
            throw new Error(localError.message);
        }

        if (localData) {
            return { data: localData, error: null, source: 'local' };
        }
        
        return { data: null, error: 'Cliente no encontrado en la base de datos local.', source: 'not_found' };

    } catch (error: any) {
        console.error('Error en findClientByDoc:', error);
        return { data: null, error: `Error del servidor: ${error.message}`, source: 'error' };
    }
}

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
    const isDni = docNumber.length === 8;
    
    if (!isRuc && !isDni) {
        return { error: 'El documento debe tener 8 (DNI) o 11 (RUC) dígitos.', data: null };
    }

    const type = isRuc ? 'ruc' : 'dni';
    const url = `https://api.apis.net.pe/v1/${type}?numero=${docNumber}`;

    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });

        const responseData = await response.json();

        if (!response.ok || responseData.error) {
             const errorMessage = responseData.message || responseData.error || `Error ${response.status} al consultar la API.`;
             throw new Error(errorMessage);
        }

        const normalizedData = {
            name: isRuc ? responseData.nombre : `${responseData.nombres} ${responseData.apellidoPaterno} ${responseData.apellidoMaterno}`.trim(),
            num_doc: responseData.numeroDocumento || docNumber,
            address: responseData.direccion || '',
            ubigeo: responseData.ubigeo || null,
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (api.apis.net.pe):", error);
        return { error: `Servicio de consulta no disponible: ${error.message}`, data: null };
    }
}
