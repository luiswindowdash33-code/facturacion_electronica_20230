
import { NextRequest, NextResponse } from 'next/server';

// This is the public URL of your n8n webhook.
// It should be the production webhook URL that is accessible from the internet.
const N8N_WEBHOOK_URL = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

export async function GET(request: NextRequest) {
  try {
    // The client sends all data as query parameters.
    // We get the full search string from the incoming request.
    const queryString = request.nextUrl.search; // This will be "?param1=value1&param2=value2..."
    
    // We construct the full URL to call the n8n webhook, appending the query string.
    const finalUrl = `${N8N_WEBHOOK_URL}${queryString}`;

    // We make a GET request to the n8n webhook, forwarding all the parameters.
    const n8nResponse = await fetch(finalUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    // Check if the request to n8n was successful.
    if (n8nResponse.ok) {
      // If successful, return a success response to the client.
      const data = await n8nResponse.json();
      return NextResponse.json(data, { status: 200 });
    } else {
      // If n8n returned an error, capture the error message and status.
      const errorText = await n8nResponse.text();
      return NextResponse.json({ message: `Error desde n8n: ${errorText}`, status: n8nResponse.status }, { status: n8nResponse.status });
    }
  } catch (error: any) {
    // This catches network errors, e.g., if the n8n server is down or the URL is wrong.
    console.error('Error al contactar n8n:', error);
    return NextResponse.json({ message: `Error de red al contactar el webhook: ${error.message}` }, { status: 500 });
  }
}
