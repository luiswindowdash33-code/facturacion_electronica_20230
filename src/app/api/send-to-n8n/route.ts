
import { NextResponse, type NextRequest } from 'next/server';

// IMPORTANTE: Reemplaza esta URL con tu webhook de producción real de n8n
const N8N_WEBHOOK_URL = 'https://webhook.site/b95d4dae-6751-4d35-968b-1428f5370d06'; // <-- REEMPLAZA ESTO

export async function POST(request: NextRequest) {
  try {
    const invoiceData = await request.json();

    // Reenviar los datos al webhook de n8n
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
      // Intentar parsear el error por si es JSON
      try {
        const errorJson = JSON.parse(errorText);
        return NextResponse.json({ message: `Error from n8n: ${JSON.stringify(errorJson)}` }, { status: response.status });
      } catch (e) {
        return NextResponse.json({ message: `Error from n8n: ${errorText}` }, { status: response.status });
      }
    }

    const responseData = await response.json();
    return NextResponse.json(responseData, { status: 200 });

  } catch (error: any) {
    console.error('API Route Error:', error);
    return NextResponse.json({ message: `Internal Server Error: ${error.message}` }, { status: 500 });
  }
}
