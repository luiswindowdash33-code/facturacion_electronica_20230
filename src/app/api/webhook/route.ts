
'use server';

import {NextRequest, NextResponse} from 'next/server';

const N8N_WEBHOOK_BASE_URL =
  'https://facturacion-plus.com/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function POST(request: NextRequest) {
  try {
    const requestData = await request.json();

    // The details array needs to be stringified to be sent as a single query parameter.
    const detailsString = JSON.stringify(requestData.details);
    const modifiedData = { ...requestData, details: detailsString };

    // Build the query string from the request data
    const queryParams = new URLSearchParams(modifiedData).toString();
    const finalUrl = `${N8N_WEBHOOK_BASE_URL}?${queryParams}`;

    // The server makes the GET request to the n8n webhook with the data in the URL
    const n8nResponse = await fetch(finalUrl, {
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
