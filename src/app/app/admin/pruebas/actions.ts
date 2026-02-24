'use server';

import * as cheerio from 'cheerio';
import { createSupabaseServerClient } from "@/lib/supabaseClient";

/**
 * Convierte el texto de fecha de SUNAT (ej: "16 Feb") a formato YYYY-MM-DD
 */
function parseSunatDate(dateText: string, periodYear: number, periodMonthName: string): string | null {
    if (!dateText || dateText.length < 3) return null;
    
    // Limpiar el texto de caracteres invisibles, saltos de línea o asteriscos
    const cleanDate = dateText.replace(/[*]/g, '').replace(/\s+/g, ' ').trim();
    
    try {
        const monthsMap: { [key: string]: string } = {
            'ene': '01', 'feb': '02', 'mar': '03', 'abr': '04', 'may': '05', 'jun': '06',
            'jul': '07', 'ago': '08', 'set': '09', 'sep': '09', 'oct': '10', 'nov': '11', 'dic': '12'
        };

        const parts = cleanDate.split(' ');
        if (parts.length < 2) return null;

        const day = parts[0].padStart(2, '0');
        const monthPart = parts[1].substring(0, 3).toLowerCase();
        const month = monthsMap[monthPart];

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
        const monthKeys = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

        // Buscamos todas las tablas y analizamos sus filas
        $('table').each((_, table) => {
            $(table).find('tr').each((__, tr) => {
                const cells = $(tr).find('td').map((___, td) => $(td).text().trim()).get();
                
                if (cells.length >= 8) {
                    const firstCell = cells[0].toLowerCase();
                    const isMonthRow = monthKeys.some(m => firstCell.includes(m));

                    if (isMonthRow) {
                        // Limpiar el nombre del periodo (ej: "ENERO 2026" -> "Ene-2026")
                        const monthAbbr = firstCell.substring(0, 3);
                        const formattedPeriodo = monthAbbr.charAt(0).toUpperCase() + monthAbbr.slice(1) + "-" + year;
                        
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
                            fecha_vencimiento: parseSunatDate(cells[m.idx], year, firstCell)
                        })).filter(v => v.fecha_vencimiento !== null);

                        if (vencimientos.length > 0) {
                            structuredResults.push({
                                periodo_tributario: formattedPeriodo,
                                vencimientos: vencimientos
                            });
                        }
                    }
                }
            });
        });

        if (structuredResults.length === 0) {
            throw new Error('No se pudo leer la tabla. SUNAT podría haber bloqueado la conexión o cambiado el diseño.');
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

        // Limpiar los periodos que vamos a insertar para evitar duplicados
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
