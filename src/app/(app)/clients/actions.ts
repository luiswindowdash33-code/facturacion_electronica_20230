
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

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
        const { data, error } = await supabase.from('clients').insert([
            { 
                code: clientData.code,
                num_doc: clientData.num_doc,
                name: clientData.name,
                email: clientData.email,
                phone: clientData.phone,
                address: clientData.address
            }
        ]).select();
        
        if (error) throw error;
        revalidatePath('/clients');
        return { data };

    } catch (error: any) {
        console.error('Error creating client:', error);
        return { error: `Error al crear el cliente: ${error.message}` };
    }
}

export async function updateClient(id: number, clientData: any) {
    const supabase = createSupabaseServerClient();
    try {
        const { data, error } = await supabase.from('clients').update({
            code: clientData.code,
            num_doc: clientData.num_doc,
            name: clientData.name,
            email: clientData.email,
            phone: clientData.phone,
            address: clientData.address
        }).eq('id', id).select();

        if (error) throw error;
        revalidatePath('/clients');
        return { data };

    } catch (error: any) {
        console.error('Error updating client:', error);
        return { error: `Error al actualizar el cliente: ${error.message}` };
    }
}

export async function deleteClient(id: number) {
    const supabase = createSupabaseServerClient();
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

    