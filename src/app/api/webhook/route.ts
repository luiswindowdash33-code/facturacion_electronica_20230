
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const requestBody = await request.json();
    const webhookUrl = "https://facturacion-plus.com/webhook/5b9a895b-0644-4a43-a602-a7071f0088c4";

    if (!webhookUrl) {
      throw new Error("La URL del webhook no está configurada en el servidor.");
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
