
'use server';

import { NextRequest, NextResponse } from 'next/server';

const N8N_WEBHOOK_URL_BASE = process.env.N8N_WEBHOOK_URL || 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function GET(request: NextRequest) {
  try {
    // Tomar los parámetros de búsqueda directamente de la URL de la solicitud entrante.
    const { search } = new URL(request.url);
    
    // Construir la URL final para n8n, adjuntando los parámetros de búsqueda.
    const finalN8nUrl = `${N8N_WEBHOOK_URL_BASE}${search}`;
    
    console.log('Enviando solicitud GET a n8n:', finalN8nUrl);

    // Realizar la solicitud GET a n8n.
    const n8nResponse = await fetch(finalN8nUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });
    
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
           errorMessage = 'Error 404: No encontrado. La URL del webhook es incorrecta o no es accesible.';
        } else if (errorText.toLowerCase().includes('<html>')) {
           errorMessage = `Error ${n8nResponse.status} desde el servidor de n8n.`;
        } else {
           errorMessage = errorText || errorMessage;
        }
      }

      console.error('Error desde n8n:', errorMessage);
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status });
    }

  } catch (error: any) {
    console.error('Error en el servidor proxy:', error);
    return NextResponse.json(
      { message: `Error interno en el servidor: ${error.message}` },
      { status: 500 }
    );
  }
}
