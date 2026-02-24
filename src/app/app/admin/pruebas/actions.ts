
'use server';

import * as cheerio from 'cheerio';

/**
 * Intenta leer el cronograma de vencimientos desde la web de SUNAT.
 */
export async function scrapeSunatSchedule(year: number) {
    try {
        // La URL varía según el año. Para 2026 el usuario nos proporcionó la URL directa.
        let url = `https://orientacion.sunat.gob.pe/cronograma-de-obligaciones-mensuales-ejercicio-${year}`;
        
        if (year === 2026) {
            // URL específica proporcionada por el usuario para 2026
            url = `https://www.sunat.gob.pe/orientacion/cronogramas/2026/cObligacionMensual2026.html`;
        }
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Accept-Language': 'es-ES,es;q=0.9',
            },
            cache: 'no-store'
        });

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error(`El cronograma para el año ${year} no se encuentra en la URL esperada. Verifique si la SUNAT ha cambiado la dirección.`);
            }
            throw new Error(`No se pudo acceder a la web de SUNAT (${response.status}): ${response.statusText}`);
        }

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const results: any[] = [];
        
        // Buscamos todas las tablas y filtramos las que parezcan de vencimientos
        $('table').each((i, table) => {
            const tableText = $(table).text().toLowerCase();
            
            // Verificamos si la tabla contiene palabras clave de vencimientos
            // Ampliamos los términos de búsqueda para el formato 2026
            if (tableText.includes('buenos contribuyentes') || 
                tableText.includes('último dígito') || 
                tableText.includes('fecha de vencimiento') ||
                tableText.includes('periodo tributario')) {
                
                $(table).find('tr').each((k, tr) => {
                    const cells = $(tr).find('td, th').map((l, td) => $(td).text().trim().replace(/\s+/g, ' ')).get();
                    
                    // Guardamos filas que tengan datos (más de una celda con contenido)
                    if (cells.length >= 2 && cells.some(c => c.length > 0)) {
                        results.push({
                            fila: results.length + 1,
                            datos: cells
                        });
                    }
                });
            }
        });

        if (results.length === 0) {
            return { error: 'Se accedió a la página pero no se logró identificar la tabla de vencimientos. Es posible que el diseño visual de la SUNAT sea diferente para este año.' };
        }

        return { data: results };

    } catch (error: any) {
        console.error('Error en Scraping:', error);
        return { error: error.message || 'Error desconocido durante la extracción.' };
    }
}
