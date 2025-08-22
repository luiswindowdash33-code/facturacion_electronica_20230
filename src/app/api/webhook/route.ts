
'use server';

import { NextRequest, NextResponse } from 'next/server';

// La URL de producción del webhook de n8n para recibir POST.
const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // La llamada se hace desde el servidor (el proxy) a n8n usando POST.
    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(requestData),
    });
    
    // Si la respuesta de n8n es exitosa (status 2xx), procedemos.
    if (n8nResponse.ok) {
        // Intentamos leer la respuesta como JSON.
        const responseData = await n8nResponse.json().catch(() => {
            // Si falla (porque n8n no devolvió un JSON válido, sino texto), 
            // creamos un objeto de éxito nosotros mismos.
            // Esto soluciona el error "La respuesta de n8n no es un JSON válido".
            return { success: true, message: 'Workflow ejecutado exitosamente.' };
        });
        
        return NextResponse.json(
            responseData,
            { status: 200 }
        );

    } else {
      // Si n8n responde con un error, intentamos leer el mensaje de error.
      const errorData = await n8nResponse.json().catch(() => ({}));
      const errorMessage = errorData.message || 'Error desconocido desde el webhook de n8n';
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
