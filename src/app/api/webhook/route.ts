
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const requestBody = await request.json();
    const webhookUrl = process.env.N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      throw new Error("La URL del webhook de n8n no está configurada en el servidor.");
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    const responseData = await response.json();

    if (!response.ok) {
      return NextResponse.json({ message: 'Error desde el webhook de n8n', error: responseData }, { status: response.status });
    }

    return NextResponse.json(responseData, { status: 200 });

  } catch (error: any) {
    return NextResponse.json({ message: 'Error interno del servidor al llamar al webhook', error: error.message }, { status: 500 });
  }
}
