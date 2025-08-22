
'use server';

import {NextRequest, NextResponse} from 'next/server';

// This is the production webhook URL, designed to receive complex POST requests.
const N8N_WEBHOOK_URL =
  'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // The server makes the POST request to the n8n webhook with the data in the body
    const n8nResponse = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestData),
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
