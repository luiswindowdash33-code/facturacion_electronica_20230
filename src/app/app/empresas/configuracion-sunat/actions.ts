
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
    bancos_json?: any;
    detraccion_codigo?: string | null;
};

/**
 * Obtiene la configuración de SUNAT usando Master Key para evitar bloqueos de RLS.
 */
export async function getSunatConfig() {
    const supabase = createSupabaseServerClient(true);
    try {
        const { data, error } = await supabase.from('sunat_config').select('*').limit(1).single();
        if (error && error.code !== 'PGRST116') throw error;
        return { data };
    } catch (error: any) {
        console.error('Error fetching SUNAT config:', error);
        return { error: `Error al obtener la configuración: ${error.message}` };
    }
}

export async function saveSunatConfig(configData: SunatConfigPayload) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { data: existingConfig, error: fetchError } = await supabase
            .from('sunat_config')
            .select('id')
            .limit(1)
            .single();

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
            logo_base64: configData.logo_base64,
            bancos_json: configData.bancos_json || {},
            detraccion_codigo: configData.detraccion_codigo || null
        };

        if (existingConfig) {
            const { error: updateError } = await supabase
                .from('sunat_config')
                .update(dataToSave)
                .eq('id', existingConfig.id);
            
            if (updateError) throw updateError;
        } else {
            const { error: insertError } = await supabase
                .from('sunat_config')
                .insert(dataToSave);

            if (insertError) throw insertError;
        }

        revalidatePath('/app/empresas/configuracion-sunat');
        return { success: true };

    } catch (error: any) {
        console.error('Error saving SUNAT config:', error);
        return { error: `Error al guardar la configuración: ${error.message}` };
    }
}
