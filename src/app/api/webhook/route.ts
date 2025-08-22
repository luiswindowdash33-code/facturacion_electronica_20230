
'use server';

import { NextRequest, NextResponse } from 'next/server';

// La URL pública del webhook de prueba de n8n.
const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // La llamada se hace desde el servidor, usando POST y enviando los datos como JSON.
    // Esto evita los errores de CORS del navegador.
    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(requestData),
    });
    
    // Se intenta leer la respuesta de n8n como JSON.
    // Si n8n no responde con JSON (por ejemplo, si solo responde con "Workflow executed successfully"), 
    // se maneja el caso para no causar un error.
    const responseData = await n8nResponse.json().catch(() => {
        // Si la respuesta no es un JSON válido, pero el status es OK, se asume éxito.
        if (n8nResponse.ok) {
            return { success: true, message: 'Workflow executed successfully.' };
        }
        // Si no es OK y no es JSON, se crea un objeto de error.
        return { message: 'La respuesta de n8n no es un JSON válido.', status: n8nResponse.statusText };
    });

    // Si la respuesta de n8n es exitosa (status 2xx), se devuelve al cliente.
    if (n8nResponse.ok) {
      return NextResponse.json(
        responseData || { message: 'Operación exitosa' },
        { status: 200 }
      );
    } else {
      // Si n8n responde con un error, se propaga ese error al cliente.
      const errorMessage = responseData.message || 'Error desde el webhook de n8n';
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status || 500 });
    }

  } catch (error: any) {
    // Si hay un error en nuestro propio servidor (el proxy), se devuelve un error 500.
    return NextResponse.json(
      { message: `Error en el servidor proxy: ${error.message}` },
      { status: 500 }
    );
  }
}
