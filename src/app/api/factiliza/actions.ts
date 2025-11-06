'use server';

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
    const type = isRuc ? 'ruc' : 'dni';
    // Se coloca el token directamente como solicitó el usuario para evitar problemas con variables de entorno.
    const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIzOTc5OSIsImh0dHA6Ly9zY2hlbWFzLm1pY3Jvc29mdC5jb20vd3MvMjAwOC8wNi9pZGVudGl0eS9jbGFpbXMvcm9sZSI6ImNvbnN1bHRvciJ9.WezDfBPr5eix3HXXUSWk3SnnhG3yXq4StOOrJ64csSI';

    if (!token) {
        // Este chequeo ya no debería fallar, pero se mantiene por seguridad.
        return { error: 'El servicio de consulta no está configurado en el servidor (falta el token de Factiliza).', data: null };
    }

    const url = `https://api.factiliza.com/v1/${type}/info/${docNumber}`;

    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
             if (response.status === 401) {
                return { error: `Error de autenticación (401) con Factiliza. Verifique que su API Key sea correcta y esté activa.`, data: null };
            }
            throw new Error(errorData.message || `Error ${response.status} al consultar a Factiliza.`);
        }

        const data = await response.json();

        if (data.success === false) {
             throw new Error(data.message || 'La API de Factiliza devolvió un error.');
        }

        // Normalizamos la respuesta para que coincida con lo que esperamos.
        const result = data.result;
        const normalizedData = {
            name: result.nombre_o_razon_social || result.razon_social || 'N/A',
            num_doc: result.ruc || result.dni || docNumber,
            address: result.direccion_completa || result.direccion || '',
            ubigeo: result.ubigeo_sunat || result.ubigeo || null,
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (Factiliza):", error);
        return { error: `No se pudo conectar con el servicio de consulta de Factiliza: ${error.message}`, data: null };
    }
}
