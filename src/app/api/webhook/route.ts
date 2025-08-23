
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    // Esta es la URL de producción de tu webhook de n8n.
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
      // Si n8n devuelve un error, lo registramos y lo reenviamos al cliente en un formato JSON
      console.error(`Error desde n8n (${response.status}):`, responseData);
      return NextResponse.json(
        { message: 'Error desde el servicio de webhook.', details: responseData },
        { status: response.status }
      );
    }

    // Si todo va bien, devolvemos un mensaje de éxito
    return NextResponse.json({ message: 'Datos enviados correctamente a n8n' });

  } catch (error: any) {
    // Si hay un error en nuestro propio servidor (ej. de red)
    console.error('Error en el proxy del webhook:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor al contactar el webhook.', details: error.message }, 
      { status: 500 }
    );
  }
}
