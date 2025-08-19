
import { NextResponse, type NextRequest } from 'next/server';

// IMPORTANT: Replace this with your actual n8n production webhook URL
const N8N_WEBHOOK_URL = 'https://webhook.site/b95d4dae-6751-4d35-968b-1428f5370d06';

export async function POST(request: NextRequest) {
  try {
    const invoiceData = await request.json();

    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(invoiceData),
    });

    if (!response.ok) {
      const errorText = await response.text();
      // Forward the error from n8n
      return NextResponse.json({ message: `Error from n8n: ${errorText}` }, { status: response.status });
    }

    const responseData = await response.json();
    return NextResponse.json(responseData, { status: 200 });

  } catch (error: any) {
    console.error('API Route Error:', error);
    return NextResponse.json({ message: `Internal Server Error: ${error.message}` }, { status: 500 });
  }
}
