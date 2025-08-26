
'use server';

export async function submitInvoice(invoiceData: any) {
    // Esto es una simulación. Reemplaza la URL con tu endpoint real.
    // La URL de webhook.site es útil para depurar lo que se envía.
    const API_URL = "http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392";

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(invoiceData),
        });

        if (!response.ok) {
            const responseBody = await response.text();
            console.error("Error desde la API:", response.status, responseBody);
            // En un caso real, podrías querer parsear 'responseBody' si es un JSON de error.
            return { success: false, error: `Error de la API (${response.status}): ${responseBody || 'Sin detalles.'}` };
        }

        // Si la respuesta es exitosa pero no tiene cuerpo, o si no necesitas procesarla.
        // const responseData = await response.json(); // Descomenta si esperas una respuesta JSON.
        
        console.log("Factura enviada exitosamente a la API.");

        // Aquí iría la lógica para procesar las diferentes respuestas (XML, PDF, SUNAT)
        // y luego guardar en Supabase.
        // Por ahora, solo confirmamos el envío exitoso.
        
        return { success: true };

    } catch (error) {
        console.error("Error de conexión o en la Server Action:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Ocurrió un error desconocido." };
    }
}
