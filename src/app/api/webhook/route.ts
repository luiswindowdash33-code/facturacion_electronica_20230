
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const responseData = await response.text();

    if (!response.ok) {
      return new NextResponse(responseData, { status: response.status });
    }

    return NextResponse.json({ message: 'Webhook processed successfully', n8nResponse: responseData });

  } catch (error: any) {
    console.error('Error in webhook proxy:', error);
    return new NextResponse(error.message || 'An unknown error occurred.', { status: 500 });
  }
}
