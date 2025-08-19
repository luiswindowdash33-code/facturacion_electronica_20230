
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const invoiceData = await request.json();
    const webhookUrl = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      throw new Error("La URL del webhook de n8n no está configurada en las variables de entorno.");
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invoiceData),
    });

    if (!response.ok) {
        const errorBody = await response.text();
        console.error("Error desde n8n:", errorBody);
        throw new Error(`Error desde n8n: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("Error en la ruta API /api/send-to-n8n:", error);
    return NextResponse.json(
      { message: `Error interno del servidor al conectar con n8n: ${error.message}` },
      { status: 500 }
    );
  }
}
