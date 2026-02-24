
'use server';

import * as cheerio from 'cheerio';

/**
 * Intenta leer el cronograma de vencimientos desde la web de SUNAT.
 */
export async function scrapeSunatSchedule(year: number) {
    try {
        const url = `https://orientacion.sunat.gob.pe/cronograma-de-obligaciones-mensuales-ejercicio-${year}`;
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            next: { revalidate: 0 }
        });

        if (!response.ok) {
            throw new Error(`No se pudo acceder a la web de SUNAT: ${response.statusText}`);
        }

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const results: any[] = [];
        
        // SUNAT usa tablas para los cronogramas.
        $('table').each((i, table) => {
            const text = $(table).text().toLowerCase();
            // Buscamos palabras clave para asegurarnos de que es la tabla de vencimientos
            if (text.includes('dígito') || text.includes('ruc') || text.includes('fecha')) {
                $(table).find('tr').each((k, tr) => {
                    const cells = $(tr).find('td, th').map((l, td) => $(td).text().trim()).get();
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
            return { error: 'No se encontró la tabla de vencimientos en la página. Es posible que el diseño de la web de SUNAT haya cambiado.' };
        }

        return { data: results };

    } catch (error: any) {
        console.error('Error en Scraping:', error);
        return { error: `Error durante la extracción: ${error.message}` };
    }
}
