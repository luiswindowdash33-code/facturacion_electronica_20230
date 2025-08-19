
import { NextResponse, type NextRequest } from 'next/server';

// La URL del webhook ahora se lee desde las variables de entorno.
// Asegúrate de que el archivo .env en la raíz del proyecto tenga la URL correcta.
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

export async function POST(request: NextRequest) {
  if (!N8N_WEBHOOK_URL) {
    console.error('Error: La variable de entorno N8N_WEBHOOK_URL no está configurada.');
    return NextResponse.json({ message: 'La configuración del servidor es incorrecta: no se encontró la URL del webhook.' }, { status: 500 });
  }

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
        console.error('Error recibido de n8n (JSON):', errorJson);
        return NextResponse.json({ message: `Error from n8n: ${JSON.stringify(errorJson)}` }, { status: response.status });
      } catch (e) {
        console.error('Error recibido de n8n (texto):', errorText);
        return NextResponse.json({ message: `Error from n8n: ${errorText}` }, { status: response.status });
      }
    }

    const responseData = await response.json();
    return NextResponse.json(responseData, { status: 200 });

  } catch (error: any) {
    console.error('API Route Error:', error);
    // Proporcionar un mensaje de error más detallado
    return NextResponse.json({ message: `Error interno del servidor al intentar conectar con n8n: ${error.message}` }, { status: 500 });
  }
}
