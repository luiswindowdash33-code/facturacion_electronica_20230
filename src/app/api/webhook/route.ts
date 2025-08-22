
'use server';

import { NextRequest, NextResponse } from 'next/server';

const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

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
    
    if (n8nResponse.ok) {
        try {
            const responseData = await n8nResponse.json();
            return NextResponse.json(responseData, { status: 200 });
        } catch (e) {
            // Si n8n responde con éxito pero sin un cuerpo JSON, devolvemos un éxito genérico.
            return NextResponse.json({ success: true, message: 'Workflow ejecutado exitosamente.' }, { status: 200 });
        }
    } else {
      // Si n8n responde con un error, intentamos leer el mensaje de error.
      const errorData = await n8nResponse.json().catch(() => ({}));
      const errorMessage = errorData.message || `Error desde n8n con status: ${n8nResponse.status}`;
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
