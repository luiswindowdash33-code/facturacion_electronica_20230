'use server';

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
    // Por ahora, solo manejamos RUC como solicitó el usuario.
    const type = 'ruc';
    const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIzOTc5OSIsImh0dHA6Ly9zY2hlbWFzLm1pY3Jvc29mdC5jb20vd3MvMjAwOC8wNi9pZGVudGl0eS9jbGFpbXMvcm9sZSI6ImNvbnN1bHRvciJ9.WezDfBPr5eix3HXXUSWk3SnnhG3yXq4StOOrJ64csSI';

    const url = `https://api.factiliza.com/v1/${type}/info/${docNumber}`;

    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok || data.success === false) {
             const errorMessage = data.message || `Error ${response.status} al consultar a Factiliza.`;
             if (response.status === 401) {
                return { error: `Error de autenticación (401) con Factiliza. Verifique que su API Key sea correcta y esté activa.`, data: null };
            }
            throw new Error(errorMessage);
        }

        // Corregido: Los datos están en la raíz del objeto, no dentro de 'result'.
        const normalizedData = {
            name: data.nombre_o_razon_social || '',
            num_doc: data.ruc || docNumber,
            address: data.direccion_completa || data.direccion || '',
            ubigeo: data.ubigeo_sunat || data.ubigeo || null,
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (Factiliza):", error);
        return { error: `No se pudo conectar con el servicio de consulta de Factiliza: ${error.message}`, data: null };
    }
}
