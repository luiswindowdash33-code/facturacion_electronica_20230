
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const webhookUrl = 'https://facturacion-plus.com/webhook/dd77704d-bcb1-4e23-84d1-11fd702b8392';
  
  try {
    const documentData = await request.json();

    const webhookResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(documentData),
    });

    if (webhookResponse.ok) {
      const responseData = await webhookResponse.json();
      return NextResponse.json({ success: true, data: responseData });
    } else {
      const errorBody = await webhookResponse.text();
      return NextResponse.json(
        { success: false, message: 'El servidor del webhook respondió con un error.', details: errorBody },
        { status: webhookResponse.status }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: 'No se pudo conectar con el servidor proxy.', error: error.message },
      { status: 500 }
    );
  }
}
