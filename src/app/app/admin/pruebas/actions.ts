
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import * as cheerio from 'cheerio';

export async function scrapeSunatSchedule(year: number) {
    try {
        // URL oficial de la SUNAT para el cronograma (ejemplo para 2025)
        const url = `https://orientacion.sunat.gob.pe/cronograma-de-obligaciones-mensuales-ejercicio-${year}`;
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            next: { revalidate: 0 } // No cachear para pruebas
        });

        if (!response.ok) {
            throw new Error(`No se pudo acceder a la web de SUNAT: ${response.statusText}`);
        }

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const results: any[] = [];
        
        // La SUNAT suele publicar los datos en tablas. Buscamos la tabla de obligaciones mensuales.
        // Nota: Este selector puede cambiar si la SUNAT cambia su web.
        $('table').each((i, table) => {
            const headers = $(table).find('th').map((j, th) => $(th).text().trim()).get();
            
            // Verificamos si es la tabla correcta buscando palabras clave
            if (headers.some(h => h.toLowerCase().includes('dígito') || h.toLowerCase().includes('ruc'))) {
                $(table).find('tr').each((k, tr) => {
                    const cells = $(tr).find('td').map((l, td) => $(td).text().trim()).get();
                    if (cells.length > 0) {
                        results.push({
                            fila: k,
                            datos: cells
                        });
                    }
                });
            }
        });

        if (results.length === 0) {
            return { error: 'No se encontró la tabla de vencimientos en la página. Es posible que el diseño haya cambiado.' };
        }

        return { data: results, rawHtmlLength: html.length };

    } catch (error: any) {
        console.error('Error en Scraping:', error);
        return { error: `Error durante la extracción: ${error.message}` };
    }
}

export async function saveScrapedData(vencimientos: any[]) {
    const supabase = createSupabaseServerClient(true);
    try {
        // Aquí iría la lógica para limpiar y guardar en la tabla sunat_vencimientos
        // Por ahora lo dejamos como simulación para la página de pruebas
        return { success: true, message: 'Simulación de guardado completada.' };
    } catch (error: any) {
        return { error: error.message };
    }
}
