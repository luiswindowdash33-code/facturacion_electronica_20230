
'use server';

import { NextRequest, NextResponse } from 'next/server';

// Apunta a la URL de prueba que ha demostrado responder, aunque sea con errores de datos.
const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      // Envía los datos recibidos directamente en el cuerpo de la petición a n8n.
      body: JSON.stringify(requestData),
    });
    
    // Si la respuesta de n8n es exitosa (2xx)
    if (n8nResponse.ok) {
        try {
            // Intenta interpretar la respuesta como JSON.
            const responseData = await n8nResponse.json();
            return NextResponse.json(responseData, { status: 200 });
        } catch (e) {
            // Si n8n responde con éxito pero sin un cuerpo JSON (o un cuerpo vacío),
            // lo cual es común, devolvemos una respuesta de éxito genérica.
            return NextResponse.json({ success: true, message: 'Workflow ejecutado exitosamente.' }, { status: 200 });
        }
    } else {
      // Si n8n responde con un error (4xx o 5xx)
      const errorData = await n8nResponse.json().catch(() => ({}));
      const errorMessage = errorData.message || `Error desde n8n con status: ${n8nResponse.status}`;
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status || 500 });
    }

  } catch (error: any) {
    console.error('Error en el servidor proxy:', error);
    return NextResponse.json(
      { message: `Error en el servidor proxy: ${error.message}` },
      { status: 500 }
    );
  }
}
