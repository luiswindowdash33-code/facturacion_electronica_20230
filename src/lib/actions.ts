
'use server';

import { createSupabaseServerClient } from '@/lib/supabaseClient';

export async function generateSignedUrl(filePath: string) {
  if (!filePath) {
    console.error("No file path provided to generate signed URL.");
    return { error: "No se proporcionó la ruta del archivo." };
  }

  // NOTE: This assumes you have created a bucket named 'guardarpdf'
  const BUCKET_NAME = 'guardarpdf';
  const supabase = createSupabaseServerClient();
  
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(filePath, 300); // 300 seconds = 5 minutes validity

  if (error) {
    console.error('Error generating signed URL:', error);
    return { error: "Error al generar la URL segura." };
  }

  // Embed the PDF in Google Docs Viewer for a better viewing experience
  const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(data.signedUrl)}&embedded=true`;

  return { url: viewerUrl };
}
