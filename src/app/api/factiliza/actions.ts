'use server';

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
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

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ message: `Error ${response.status}` }));
             if (response.status === 401) {
                return { error: `Error de autenticación (401) con Factiliza. Verifique que su API Key sea correcta y esté activa.`, data: null };
            }
            throw new Error(errorData.message || `Error ${response.status} al consultar a Factiliza.`);
        }

        const data = await response.json();

        if (data.success === false) {
             throw new Error(data.message || 'La API de Factiliza devolvió un error.');
        }

        const result = data.result;
        
        let normalizedData;

        if (isRuc) {
            normalizedData = {
                name: result.nombre_o_razon_social || '',
                num_doc: result.ruc || docNumber,
                address: result.direccion_completa || result.direccion || '',
                ubigeo: result.ubigeo_sunat || result.ubigeo || null,
            };
        } else { // Es DNI
            normalizedData = {
                name: result.nombre_completo || `${result.nombres || ''} ${result.apellido_paterno || ''} ${result.apellido_materno || ''}`.trim(),
                num_doc: result.dni || docNumber,
                address: result.direccion_completa || result.direccion || '',
                ubigeo: result.ubigeo_sunat || result.ubigeo || null,
            };
        }
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (Factiliza):", error);
        return { error: `No se pudo conectar con el servicio de consulta de Factiliza: ${error.message}`, data: null };
    }
}
