
'use server';

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    // Detectar si es RUC (11 dígitos) o DNI (8 dígitos)
    const isRuc = docNumber.length === 11;
    const isDni = docNumber.length === 8;
    
    if (!isRuc && !isDni) {
        return { error: 'El número de documento debe tener 8 (DNI) u 11 (RUC) dígitos.', data: null };
    }

    const type = isRuc ? 'ruc' : 'dni';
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

        const responseData = await response.json();

        if (!response.ok || responseData.success === false) {
             const errorMessage = responseData.message || `Error ${response.status} al consultar a Factiliza.`;
             if (response.status === 401) {
                return { error: `Error de autenticación (401) con Factiliza. Verifique que su API Key sea correcta y esté activa.`, data: null };
            }
            throw new Error(errorMessage);
        }

        const resultData = responseData.data;

        // Mapeamos los campos de la API a los campos que necesita el formulario.
        // Se manejan las diferencias entre la respuesta de RUC y DNI.
        const normalizedData = {
            name: isRuc ? resultData.nombre_o_razon_social : resultData.nombre_completo,
            num_doc: resultData.numero || docNumber,
            address: resultData.direccion_completa || resultData.direccion || '',
            ubigeo: resultData.ubigeo_sunat || null,
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (Factiliza):", error);
        return { error: `No se pudo conectar con el servicio de consulta de Factiliza: ${error.message}`, data: null };
    }
}
