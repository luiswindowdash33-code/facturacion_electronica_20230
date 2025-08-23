
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    // La URL de producción de tu webhook de n8n
    const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const responseData = await response.text();

    if (!response.ok) {
      // Si n8n devuelve un error, lo reenviamos al cliente
      console.error('Error desde n8n:', responseData);
      return new NextResponse(responseData, { status: response.status, statusText: response.statusText });
    }

    // Si todo va bien, devolvemos la respuesta de n8n
    return NextResponse.json({ message: 'Datos enviados correctamente a n8n', n8nResponse: responseData });

  } catch (error: any) {
    console.error('Error en el proxy del webhook:', error);
    return new NextResponse(error.message || 'Ocurrió un error desconocido en el servidor proxy.', { status: 500 });
  }
}
