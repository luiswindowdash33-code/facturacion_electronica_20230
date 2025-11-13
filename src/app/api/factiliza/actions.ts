'use server';
import 'dotenv/config'

// This is a server-side only file.
// It is safe to use environment variables here.

export async function queryRucDni(docNumber: string) {
    const isRuc = docNumber.length === 11;
    const isDni = docNumber.length === 8;
    
    if (!isRuc && !isDni) {
        return { error: 'El número de documento debe tener 8 (DNI) o 11 (RUC) dígitos.', data: null };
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
            name: isRuc ? responseData.nombre : (responseData.nombres + ' ' + responseData.apellidoPaterno + ' ' + responseData.apellidoMaterno).trim(),
            num_doc: responseData.numeroDocumento || docNumber,
            address: responseData.direccion || '',
            ubigeo: responseData.ubigeo || null,
        };
        
        return { data: normalizedData, error: null };

    } catch (error: any) {
        console.error("Error en queryRucDni (api.apis.net.pe):", error);
        return { error: `No se pudo conectar con el servicio de consulta: ${error.message}`, data: null };
    }
}
