
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';
  
  try {
    const body = await request.json();

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (response.ok) {
      const responseBody = await response.json().catch(() => ({}));
      return NextResponse.json({ success: true, data: responseBody });
    } else {
      const errorBody = await response.text().catch(() => '');
      console.error(`Error from n8n webhook: ${response.status} ${response.statusText}`, errorBody);
      return NextResponse.json(
        { success: false, message: `Error from webhook: ${response.status}`, error: errorBody },
        { status: response.status }
      );
    }
  } catch (error: any) {
    console.error('Error in our proxy API:', error);
    return NextResponse.json(
      { success: false, message: 'Internal Server Error', error: error.message },
      { status: 500 }
    );
  }
}
