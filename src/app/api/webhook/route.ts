
'use server';

import { NextRequest, NextResponse } from 'next/server';

const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // Build the query string from the request data
    const queryParams = new URLSearchParams();

    for (const key in requestData) {
      if (key === 'details') {
        // n8n might not handle nested JSON well in GET requests.
        // We'll stringify it, but this might need adjustment on the n8n side.
        queryParams.append(key, JSON.stringify(requestData[key]));
      } else if (requestData[key] !== undefined && requestData[key] !== null) {
        queryParams.append(key, requestData[key].toString());
      }
    }

    const urlWithParams = `${N8N_WEBHOOK_URL}?${queryParams.toString()}`;

    // The server makes the GET request to the n8n webhook
    const n8nResponse = await fetch(urlWithParams, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const responseData = await n8nResponse.json().catch(() => ({}));

    if (n8nResponse.ok) {
      return NextResponse.json(
        responseData || { message: 'Operación exitosa' },
        { status: 200 }
      );
    } else {
      const errorMessage = responseData.message || 'Error desde el webhook de n8n';
      return NextResponse.json({ message: errorMessage }, { status: n8nResponse.status || 500 });
    }
  } catch (error: any) {
    return NextResponse.json(
      { message: `Error en el proxy: ${error.message}` },
      { status: 500 }
    );
  }
}
