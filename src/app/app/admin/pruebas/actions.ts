'use server';

import * as cheerio from 'cheerio';
import { createSupabaseServerClient } from "@/lib/supabaseClient";

/**
 * Convierte el texto de fecha de SUNAT (ej: "16 Feb") a formato YYYY-MM-DD
 */
function parseSunatDate(dateText: string, periodYear: number, periodMonthName: string): string | null {
    if (!dateText || dateText.length < 3) return null;
    
    // Limpiar el texto de caracteres invisibles o extraños
    const cleanDate = dateText.replace(/[^a-zA-Z0-9 ]/g, '').trim();
    
    try {
        const monthsMap: { [key: string]: string } = {
            'Ene': '01', 'Feb': '02', 'Mar': '03', 'Abr': '04', 'May': '05', 'Jun': '06',
            'Jul': '07', 'Ago': '08', 'Set': '09', 'Oct': '10', 'Nov': '11', 'Dic': '12'
        };

        const parts = cleanDate.split(' ');
        if (parts.length < 2) return null;

        const day = parts[0].padStart(2, '0');
        const monthAbbr = parts[1].substring(0, 3);
        const month = monthsMap[monthAbbr];

        if (!month) return null;

        // Inteligencia de Año: Si el periodo es Diciembre y el vencimiento es en Enero, es el año siguiente
        let targetYear = periodYear;
        if (periodMonthName.toLowerCase().includes('dic') && month === '01') {
            targetYear = periodYear + 1;
        }

        return `${targetYear}-${month}-${day}`;
    } catch (e) {
        return null;
    }
}

/**
 * Scrapea la web de SUNAT y estructura los datos exactamente para la tabla sunat_vencimientos
 */
export async function scrapeSunatSchedule(year: number) {
    try {
        const url = `https://www.sunat.gob.pe/orientacion/cronogramas/${year}/cObligacionMensual${year}.html`;
        
        const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' },
            cache: 'no-store'
        });

        if (!response.ok) throw new Error(`Error al acceder a SUNAT: ${response.status}`);

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const structuredResults: any[] = [];
        const monthAbbrs = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];

        // Buscamos la tabla que contiene los vencimientos
        $('table').each((_, table) => {
            const rows = $(table).find('tr');
            if (rows.length < 10) return; // Ignorar tablas pequeñas que no son el cronograma

            rows.each((__, tr) => {
                const cells = $(tr).find('td').map((___, td) => $(td).text().trim()).get();
                
                // Una fila válida del cronograma debe tener al menos 8 celdas y empezar con un mes válido
                const firstCell = cells[0] || '';
                const isMonthRow = monthAbbrs.some(abbr => firstCell.startsWith(abbr));

                if (cells.length >= 8 && isMonthRow) {
                    const periodo = firstCell;
                    
                    // Mapeo oficial de columnas SUNAT
                    const mapping = [
                        { digito: "0", idx: 1 },
                        { digito: "1", idx: 2 },
                        { digito: "2,3", idx: 3 },
                        { digito: "4,5", idx: 4 },
                        { digito: "6,7", idx: 5 },
                        { digito: "8,9", idx: 6 },
                        { digito: "Buenos Contribuyentes", idx: 7 }
                    ];

                    const vencimientos = mapping.map(m => ({
                        ultimo_digito_ruc: m.digito,
                        fecha_vencimiento: parseSunatDate(cells[m.idx], year, periodo)
                    })).filter(v => v.fecha_vencimiento !== null);

                    if (vencimientos.length > 0) {
                        structuredResults.push({
                            periodo_tributario: periodo,
                            vencimientos: vencimientos
                        });
                    }
                }
            });
        });

        if (structuredResults.length === 0) {
            throw new Error('No se encontró la tabla de vencimientos. Verifique si SUNAT cambió la URL o el diseño.');
        }

        return { data: structuredResults };

    } catch (error: any) {
        console.error("Scraping error:", error);
        return { error: error.message };
    }
}

/**
 * Guarda los datos estructurados en la tabla sunat_vencimientos
 */
export async function syncSunatSchedule(data: any[]) {
    const supabase = createSupabaseServerClient(true);
    
    try {
        const rowsToInsert: any[] = [];
        data.forEach(month => {
            month.vencimientos.forEach((v: any) => {
                rowsToInsert.push({
                    periodo_tributario: month.periodo_tributario,
                    ultimo_digito_ruc: v.ultimo_digito_ruc,
                    fecha_vencimiento: v.fecha_vencimiento
                });
            });
        });

        if (rowsToInsert.length === 0) throw new Error("No hay datos válidos para procesar.");

        // Extraer periodos únicos para limpiar antes de insertar (evita duplicados)
        const periods = [...new Set(rowsToInsert.map(r => r.periodo_tributario))];
        
        const { error: deleteError } = await supabase
            .from('sunat_vencimientos')
            .delete()
            .in('periodo_tributario', periods);

        if (deleteError) throw deleteError;

        const { error: insertError } = await supabase
            .from('sunat_vencimientos')
            .insert(rowsToInsert);

        if (insertError) throw insertError;

        return { success: true, count: rowsToInsert.length };

    } catch (error: any) {
        console.error("Sync error:", error);
        return { error: error.message };
    }
}
