'use server';

import {NextRequest, NextResponse} from 'next/server';

// La URL de producción de n8n, incluyendo la ruta de "test" que está activa.
const N8N_WEBHOOK_URL =
  'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // Construir la URL con parámetros de consulta
    const params = new URLSearchParams();
    for (const key in requestData) {
      if (Array.isArray(requestData[key])) {
        // Para los 'details', los unimos en un string JSON
        params.append(key, JSON.stringify(requestData[key]));
      } else {
        params.append(key, requestData[key]);
      }
    }
    
    const urlWithParams = `${N8N_WEBHOOK_URL}?${params.toString()}`;

    // El servidor hace la petición GET al webhook
    const n8nResponse = await fetch(urlWithParams, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (n8nResponse.ok) {
       const responseData = await n8nResponse.json().catch(() => ({}));
       return NextResponse.json(
        responseData || { message: 'Operación exitosa' },
        { status: 200 }
      );
    } else {
       const errorData = await n8nResponse.json().catch(() => ({}));
       const errorMessage = errorData.message || 'Error desde el webhook de n8n';
       return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status });
    }
  } catch (error: any) {
    return NextResponse.json(
      { message: `Error en el proxy: ${error.message}` },
      { status: 500 }
    );
  }
}
