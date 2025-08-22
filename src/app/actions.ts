'use server';

import { revalidatePath } from 'next/cache';

export async function sendToWebhook(formData: any) {
  const webhookUrl = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;

  if (!webhookUrl) {
    return {
      success: false,
      message: "La URL del webhook de n8n no está configurada.",
    };
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });

    if (response.ok) {
       revalidatePath('/invoices');
       return {
         success: true,
         message: `El comprobante ${formData.serie}-${formData.correlativo} ha sido emitido.`,
       };
    } else {
      const errorData = await response.json();
      const errorMessage = errorData.message || 'Error desconocido desde el servidor';
      return {
        success: false,
        message: `No se pudo emitir el comprobante: ${errorMessage}`,
      };
    }
  } catch (error: any) {
    console.error("Error al enviar a la API:", error);
    return {
        success: false,
        message: `No se pudo emitir el comprobante: ${error.message}`,
    };
  }
}
