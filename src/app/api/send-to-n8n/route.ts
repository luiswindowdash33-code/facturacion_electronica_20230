// src/app/api/send-to-n8n/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const invoiceData = await request.json();
    
    const webhookUrl = process.env.N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      throw new Error("La URL del webhook de n8n no está configurada en el servidor.");
    }
    
    const n8nResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(invoiceData),
    });

    if (!n8nResponse.ok) {
      const errorText = await n8nResponse.text();
      // Enviar el error de n8n de vuelta al cliente para más detalles.
      return new NextResponse(JSON.stringify({ message: `Error desde n8n: ${errorText}` }), { status: n8nResponse.status });
    }

    const responseData = await n8nResponse.json();
    return NextResponse.json(responseData);

  } catch (error: any) {
    console.error("Error en la ruta API /api/send-to-n8n:", error);
    // Devolver un error genérico pero informativo al cliente.
    return new NextResponse(JSON.stringify({ message: `Error interno del servidor al conectar con n8n: ${error.message}` }), { status: 500 });
  }
}
