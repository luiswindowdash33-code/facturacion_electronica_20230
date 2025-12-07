
'use server';

// Este archivo contendrá la lógica específica para comunicarse con el puente de WhatsApp.

/**
 * Obtiene el token de sesión de 24 horas para interactuar con la API.
 * En una implementación futura, esto debería cachear el token hasta que expire.
 */
async function getSessionToken() {
    const apiUser = process.env.WHATSAPP_API_USER;
    const apiPassword = process.env.WHATSAPP_API_PASSWORD;

    if (!apiUser || !apiPassword) {
        console.error('Credenciales de API de WhatsApp no configuradas en las variables de entorno.');
        return { error: 'El servidor no está configurado para enviar mensajes de WhatsApp.' };
    }

    try {
        // Esta es una URL de ejemplo, la reemplazaremos por la correcta.
        const response = await fetch('https://api.apisperu.net/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                username: apiUser,
                password: apiPassword,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Error de autenticación con el servicio de WhatsApp.');
        }

        const data = await response.json();
        return { token: data.token };

    } catch (error: any) {
        console.error('Error al obtener el token de sesión de WhatsApp:', error);
        return { error: error.message };
    }
}


/**
 * Envía un mensaje de WhatsApp a través del puente.
 * @param to El número de teléfono del destinatario en formato internacional (ej: 51999888777).
 * @param message El mensaje de texto a enviar.
 */
export async function sendWhatsAppMessage(to: string, message: string) {
    
    // 1. Obtener el token de sesión.
    const tokenResult = await getSessionToken();
    if (tokenResult.error || !tokenResult.token) {
        return { success: false, error: tokenResult.error };
    }

    const bridgeUrl = process.env.WHATSAPP_BRIDGE_URL;
    if (!bridgeUrl) {
        return { success: false, error: 'La URL del puente de WhatsApp no está configurada.' };
    }

    try {
        const response = await fetch(`${bridgeUrl}/messages/send`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${tokenResult.token}`,
            },
            body: JSON.stringify({
                "number": to,
                "message": message,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('Error desde el puente de WhatsApp:', errorData);
            throw new Error(errorData.message || `El puente de WhatsApp respondió con un error ${response.status}.`);
        }

        const data = await response.json();
        return { success: true, data };

    } catch (error: any) {
        console.error('Error al enviar el mensaje de WhatsApp:', error);
        return { success: false, error: error.message };
    }
}
