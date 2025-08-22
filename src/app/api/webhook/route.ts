
'use server';

import { NextRequest, NextResponse } from 'next/server';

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
      body: JSON.stringify(requestData),
    });
    
    // Si la respuesta de n8n es exitosa (ej. status 200),
    // intentamos leer el cuerpo. Si es JSON, lo devolvemos.
    // Si no es JSON (ej. un texto simple), devolvemos un éxito genérico.
    if (n8nResponse.ok) {
        try {
            const responseData = await n8nResponse.json();
            return NextResponse.json(responseData, { status: 200 });
        } catch (e) {
            // Esto se ejecuta si n8n devuelve una respuesta exitosa pero sin cuerpo JSON.
            return NextResponse.json({ success: true, message: 'Workflow ejecutado exitosamente.' }, { status: 200 });
        }
    } else {
      // Si la respuesta de n8n indica un error (ej. 404, 500),
      // intentamos leer el cuerpo del error para más detalles.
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
