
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
    const supabase = createSupabaseServerClient(true); // Usar clave de servicio para saltar RLS
    try {
        // Usamos upsert para crear o actualizar la configuración basado en el RUC.
        // Si no hay una fila, se insertará. Si hay una fila con ese RUC, se actualizará.
        // Esto garantiza que solo exista una fila de configuración.
        const { error } = await supabase.from('sunat_config').upsert({
            ruc: configData.ruc, // Clave para el upsert
            razon_social: configData.razonSocial,
            sol_user: configData.sol_user,
            sol_pass: configData.sol_pass,
            environment: configData.entorno,
            certificate_pem: configData.certificate_pem,
            logo_base64: configData.logo_base64
        }, { onConflict: 'ruc' }); // Le decimos a Supabase que el conflicto se resuelve por la columna 'ruc'

        if (error) throw error;

        revalidatePath('/empresas/configuracion-sunat');
        return { success: true };

    } catch (error: any) {
        console.error('Error saving SUNAT config:', error);
        return { error: `Error al guardar la configuración: ${error.message}` };
    }
}
