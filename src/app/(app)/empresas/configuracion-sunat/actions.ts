
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { revalidatePath } from "next/cache";

export type SunatConfigPayload = {
    ruc: string;
    razonSocial: string;
    sol_user: string;
    sol_pass: string;
    entorno: string;
    certificate_pem: string | null;
    logo_base64: string | null;
};

export async function getSunatConfig() {
    const supabase = createSupabaseServerClient();
    try {
        // Asumimos que solo habrá una fila de configuración y la obtenemos.
        const { data, error } = await supabase.from('sunat_config').select('*').limit(1).single();
        if (error && error.code !== 'PGRST116') throw error; // PGRST116: no rows found, es un caso válido al inicio.
        return { data };
    } catch (error: any) {
        console.error('Error fetching SUNAT config:', error);
        return { error: `Error al obtener la configuración: ${error.message}` };
    }
}

export async function saveSunatConfig(configData: SunatConfigPayload) {
    const supabase = createSupabaseServerClient(true); // Usar la clave de servicio para tener permisos de escritura.
    try {
        // 1. Intentar obtener la configuración existente.
        const { data: existingConfig, error: fetchError } = await supabase
            .from('sunat_config')
            .select('id')
            .limit(1)
            .single();

        // Si hay un error y NO es porque no se encontraron filas, detenemos la operación.
        if (fetchError && fetchError.code !== 'PGRST116') {
            throw fetchError;
        }

        const dataToSave = {
            ruc: configData.ruc,
            razon_social: configData.razonSocial,
            sol_user: configData.sol_user,
            sol_pass: configData.sol_pass,
            environment: configData.entorno,
            certificate_pem: configData.certificate_pem,
            logo_base64: configData.logo_base64
        };

        if (existingConfig) {
            // 2. Si existe, ACTUALIZAMOS usando su ID.
            const { error: updateError } = await supabase
                .from('sunat_config')
                .update(dataToSave)
                .eq('id', existingConfig.id);
            
            if (updateError) throw updateError;
        } else {
            // 3. Si no existe, INSERTAMOS la primera fila.
            const { error: insertError } = await supabase
                .from('sunat_config')
                .insert(dataToSave);

            if (insertError) throw insertError;
        }

        revalidatePath('/empresas/configuracion-sunat');
        return { success: true };

    } catch (error: any) {
        console.error('Error saving SUNAT config:', error);
        return { error: `Error al guardar la configuración: ${error.message}` };
    }
}
