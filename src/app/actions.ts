
'use server';

export async function sendDocumentToWebhook(documentData: any) {
  // IMPORTANT: Replace this with your ACTUAL n8n Production Webhook URL
  const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(documentData),
    });

    if (response.ok) {
      const responseData = await response.json();
      console.log('Webhook success response:', responseData);
      return { success: true, data: responseData };
    } else {
      const errorText = await response.text();
      console.error('Webhook response error:', response.status, errorText);
      return { success: false, message: `El servidor respondió con un error: ${response.status}. ${errorText}` };
    }
  } catch (error: any) {
    console.error('Error sending data to webhook:', error);
    return { success: false, message: `No se pudo conectar con el webhook. Detalles: ${error.message}` };
  }
}
