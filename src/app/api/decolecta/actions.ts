
'use server';

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
    const type = isRuc ? 'ruc' : 'dni';
    const token = process.env.DECOLECTA_API_TOKEN;

    if (!token) {
        return { error: 'El servicio de consulta no está configurado en el servidor (falta el token).', data: null };
    }

    const url = `https://api.decolecta.com/v1/sunat/${type}?numero=${docNumber}`;

    try {
        const response = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `Error ${response.status} al consultar el documento.`);
        }

        const data = await response.json();

        // Normalizamos la respuesta para que coincida con lo que esperamos
        const normalizedData = {
            razon_social: data.razon_social || data.nombre_completo || 'N/A',
            numero_documento: data.numero_documento || docNumber,
            direccion: data.direccion || '',
            ubigeo: data.ubigeo || '',
            // Puedes añadir más campos si los necesitas
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni:", error);
        return { error: `No se pudo conectar con el servicio de consulta: ${error.message}`, data: null };
    }
}
