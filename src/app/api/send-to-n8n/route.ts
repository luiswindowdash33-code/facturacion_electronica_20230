
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const n8nWebhookUrl = 'http://localhost:5678/webhook/6132a120-0f35-4330-a7e0-f86344ab4f9c';

  try {
    const data = await request.json();

    console.log('Forwarding data to n8n:', JSON.stringify(data, null, 2));

    const n8nResponse = await fetch(n8nWebhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (n8nResponse.ok) {
      const responseData = await n8nResponse.json();
      return NextResponse.json(responseData, { status: 200 });
    } else {
      const errorText = await n8nResponse.text();
      console.error('Error from n8n:', errorText);
      return NextResponse.json(
        { message: `Error from n8n: ${n8nResponse.status} - ${errorText}` },
        { status: n8nResponse.status }
      );
    }
  } catch (error: any) {
    console.error('Internal server error forwarding to n8n:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor al intentar conectar con n8n: ' + error.message },
      { status: 500 }
    );
  }
}
