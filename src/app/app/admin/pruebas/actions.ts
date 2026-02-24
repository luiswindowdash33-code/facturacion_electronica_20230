
'use server';

import * as cheerio from 'cheerio';

/**
 * Intenta leer el cronograma de vencimientos desde la web de SUNAT.
 */
export async function scrapeSunatSchedule(year: number) {
    try {
        // La URL oficial suele tener este formato. 
        // Nota: Si la SUNAT cambia la estructura del enlace, este robot fallará y habrá que actualizarlo.
        const url = `https://orientacion.sunat.gob.pe/cronograma-de-obligaciones-mensuales-ejercicio-${year}`;
        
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
                throw new Error(`El cronograma para el año ${year} aún no ha sido publicado por SUNAT o la página ha cambiado de dirección.`);
            }
            throw new Error(`No se pudo acceder a la web de SUNAT: ${response.statusText}`);
        }

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const results: any[] = [];
        
        // SUNAT suele usar tablas para los cronogramas.
        // Buscamos todas las tablas y filtramos las que parezcan de vencimientos
        $('table').each((i, table) => {
            const tableText = $(table).text().toLowerCase();
            
            // Verificamos si la tabla contiene palabras clave de vencimientos
            if (tableText.includes('buenos contribuyentes') || tableText.includes('último dígito') || tableText.includes('fecha de vencimiento')) {
                $(table).find('tr').each((k, tr) => {
                    const cells = $(tr).find('td, th').map((l, td) => $(td).text().trim().replace(/\s+/g, ' ')).get();
                    
                    // Solo guardamos filas que tengan datos (más de 2 celdas)
                    if (cells.length > 2) {
                        results.push({
                            fila: results.length + 1,
                            datos: cells
                        });
                    }
                });
            }
        });

        if (results.length === 0) {
            return { error: 'Se accedió a la página pero no se logró identificar la tabla de vencimientos. Es posible que el diseño visual haya cambiado.' };
        }

        return { data: results };

    } catch (error: any) {
        console.error('Error en Scraping:', error);
        return { error: error.message || 'Error desconocido durante la extracción.' };
    }
}
