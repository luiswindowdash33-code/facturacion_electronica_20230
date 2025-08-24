
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const documentData = await request.json();
    const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(documentData),
    });

    if (response.ok) {
      const responseData = await response.json().catch(() => ({})); // n8n puede responder sin cuerpo
      return NextResponse.json({ success: true, data: responseData });
    } else {
      const errorBody = await response.text();
      console.error(`Error desde n8n: ${response.status}`, errorBody);
      return NextResponse.json({ success: false, error: `El servidor del webhook respondió con un error ${response.status}.` }, { status: response.status });
    }

  } catch (error: any) {
    console.error('Error en el proxy de webhook:', error);
    return NextResponse.json({ success: false, error: 'Error interno del servidor al procesar la solicitud.' }, { status: 500 });
  }
}
