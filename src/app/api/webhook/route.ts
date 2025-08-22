
import { NextRequest, NextResponse } from 'next/server';

const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function GET(request: NextRequest) {
  try {
    const queryString = request.nextUrl.search;
    
    const finalUrl = `${N8N_WEBHOOK_URL}${queryString}`;

    const n8nResponse = await fetch(finalUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (n8nResponse.ok) {
      const data = await n8nResponse.json();
      return NextResponse.json(data, { status: 200 });
    } else {
      // Devolver el error crudo del sistema, sin texto adicional.
      const errorText = await n8nResponse.text();
      return new NextResponse(errorText, { 
        status: n8nResponse.status,
        headers: { 'Content-Type': 'text/plain' } // Informar que es texto plano
      });
    }
  } catch (error: any) {
    // Si hay un error de red (ej. no se puede conectar), devolver el mensaje de error del sistema.
    return new NextResponse(error.message || 'Unknown fetch error', { 
        status: 500,
        headers: { 'Content-Type': 'text/plain' }
    });
  }
}
