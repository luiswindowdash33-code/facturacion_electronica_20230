
'use server';

import { NextRequest, NextResponse } from 'next/server';

// Lee la URL desde las variables de entorno, con un valor por defecto.
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // Log para verificar los datos que llegan desde el formulario.
    console.log('Datos recibidos para enviar a n8n:', JSON.stringify(requestData, null, 2));

    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      // Envía los datos recibidos directamente en el body.
      body: JSON.stringify(requestData),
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
        // Si la respuesta de error no es JSON, y es un HTML (como una página 404),
        // mostramos un mensaje más limpio en lugar del HTML completo.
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
