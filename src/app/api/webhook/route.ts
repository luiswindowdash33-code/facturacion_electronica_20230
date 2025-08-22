
'use server';

import { NextRequest, NextResponse } from 'next/server';

// Apunta a la URL de prueba de n8n, que el usuario ha demostrado que está activa.
const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    // 1. Recibe los datos del formulario en formato JSON.
    const requestData = await request.json();

    // DEBUG: Imprime los datos recibidos para verificar su estructura.
    console.log('Datos recibidos en el webhook:', JSON.stringify(requestData, null, 2));

    // 2. Hace una nueva petición POST a n8n, reenviando los datos.
    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', // Asegura que n8n sepa que es un JSON.
        'Accept': 'application/json',
      },
      // 3. Coloca los datos recibidos DIRECTAMENTE en el cuerpo (body).
      body: JSON.stringify(requestData),
    });
    
    // 4. Maneja la respuesta de n8n.
    if (n8nResponse.ok) {
        // Si n8n responde con éxito (2xx), intenta leer la respuesta.
        try {
            const responseData = await n8nResponse.json();
            // Devuelve la respuesta de n8n a la aplicación.
            return NextResponse.json(responseData, { status: 200 });
        } catch (e) {
            // Si n8n responde con éxito pero sin un cuerpo JSON (o cuerpo vacío),
            // devuelve una respuesta de éxito genérica a la aplicación.
            return NextResponse.json({ success: true, message: 'Workflow ejecutado exitosamente.' }, { status: 200 });
        }
    } else {
      // Si n8n responde con un error (4xx o 5xx).
      const errorText = await n8nResponse.text();
      let errorMessage = `Error desde n8n con status: ${n8nResponse.status}`;
      try {
        // Intenta parsear el texto como JSON para obtener un mensaje más detallado.
        const errorData = JSON.parse(errorText);
        errorMessage = errorData.message || errorMessage;
      } catch (e) {
        // Si no es un JSON, usa el texto del error si no está vacío.
        if (errorText) {
          errorMessage = errorText;
        }
      }
      // Devuelve el mensaje de error a la aplicación.
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status || 500 });
    }

  } catch (error: any) {
    // Si hay un error en este servidor intermediario.
    console.error('Error en el servidor proxy:', error);
    return NextResponse.json(
      { message: `Error en el servidor proxy: ${error.message}` },
      { status: 500 }
    );
  }
}
