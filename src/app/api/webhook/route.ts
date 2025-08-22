
'use server';

import { NextRequest, NextResponse } from 'next/server';

const N8N_WEBHOOK_URL_BASE = process.env.N8N_WEBHOOK_URL || 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function GET(request: NextRequest) {
  try {
    // La URL de la petición entrante ya contiene los parámetros de consulta
    const queryString = request.nextUrl.search; // Esto será "?param1=value1&param2=value2..."
    const finalUrl = `${N8N_WEBHOOK_URL_BASE}${queryString}`;
    
    console.log('Redirigiendo GET a:', finalUrl);

    // Reenviar la petición GET a n8n
    const n8nResponse = await fetch(finalUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    // Procesar la respuesta de n8n
    if (n8nResponse.ok) {
      try {
        const responseData = await n8nResponse.json();
        return NextResponse.json(responseData, { status: 200 });
      } catch (e) {
        return NextResponse.json({ success: true, message: 'Workflow ejecutado exitosamente (sin respuesta JSON).' }, { status: 200 });
      }
    } else {
      const errorText = await n8nResponse.text();
      let errorMessage = `Error desde n8n con status ${n8nResponse.status}: ${n8nResponse.statusText}`;

      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.message || errorMessage;
      } catch (e) {
         if (n8nResponse.status === 404) {
           errorMessage = `Error 404: No Encontrado. La URL del webhook (${finalUrl}) es incorrecta o no es accesible públicamente.`;
        } else if (errorText.toLowerCase().includes('<html>')) {
           errorMessage = `Error ${n8nResponse.status} desde el servidor de n8n. Revise la URL del webhook.`;
        } else {
           errorMessage = errorText || errorMessage;
        }
      }
      
      console.error('Error detallado desde n8n:', errorMessage);
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status });
    }

  } catch (error: any) {
    // Este bloque captura errores de red, como 'fetch failed'
    console.error('Error en el servidor proxy:', error);
    return NextResponse.json(
      { message: `Error interno en el servidor: ${error.message}` },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return NextResponse.json({ message: 'Este endpoint ahora solo acepta peticiones GET.' }, { status: 405 });
}

    