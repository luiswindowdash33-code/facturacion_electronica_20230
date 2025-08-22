
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const webhookUrl = process.env.N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      throw new Error('La URL del webhook de n8n no está configurada en el servidor.');
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const responseData = await response.json();

    if (!response.ok) {
      return NextResponse.json({ message: responseData.message || 'Error desde el webhook de n8n', data: responseData }, { status: response.status });
    }

    return NextResponse.json(responseData, { status: 200 });

  } catch (error: any) {
    console.error('Error en la ruta del proxy del webhook:', error);
    return NextResponse.json({ message: error.message || 'Error interno del servidor proxy' }, { status: 500 });
  }
}
