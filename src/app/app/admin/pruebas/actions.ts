
'use server';

import * as cheerio from 'cheerio';
import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { format, parse, addYears, setYear } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Procesa el texto de fecha de SUNAT (ej: "16 Feb") y lo convierte a YYYY-MM-DD
 */
function parseSunatDate(dateText: string, periodYear: number, periodMonthName: string): string | null {
    if (!dateText || dateText.length < 3) return null;
    
    // Limpiar el texto
    const cleanDate = dateText.replace(/[^a-zA-Z0-9 ]/g, '').trim();
    
    try {
        // Mapeo de meses de la SUNAT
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

        // Lógica de año: Si el periodo es Diciembre y la fecha es Enero, es el año siguiente.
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
 * Scrapea y ESTRUCTURA el cronograma de SUNAT.
 */
export async function scrapeSunatSchedule(year: number) {
    try {
        const url = `https://www.sunat.gob.pe/orientacion/cronogramas/${year}/cObligacionMensual${year}.html`;
        
        const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            cache: 'no-store'
        });

        if (!response.ok) throw new Error(`No se pudo acceder a SUNAT (Error ${response.status})`);

        const html = await response.text();
        const $ = cheerio.load(html);
        
        const structuredResults: any[] = [];
        
        // La tabla principal de la SUNAT suele ser la que tiene más filas y celdas
        $('table').each((i, table) => {
            const rows = $(table).find('tr');
            if (rows.length < 10) return; // Ignorar tablas pequeñas

            rows.each((k, tr) => {
                const cells = $(tr).find('td').map((l, td) => $(td).text().trim()).get();
                
                // Buscamos filas que empiecen con un mes (Ene, Feb, etc.)
                if (cells.length >= 8 && /^[A-Z][a-z]{2}/.test(cells[0])) {
                    const periodo = cells[0]; // Ej: "Ene-2026" o "Enero"
                    
                    // Mapeamos cada columna a los dígitos del RUC según la estructura oficial
                    const digitMapping = [
                        { digitos: "0", fecha: cells[1] },
                        { digitos: "1", fecha: cells[2] },
                        { digitos: "2,3", fecha: cells[3] },
                        { digitos: "4,5", fecha: cells[4] },
                        { digitos: "6,7", fecha: cells[5] },
                        { digitos: "8,9", fecha: cells[6] },
                        { digitos: "Buenos Contribuyentes", fecha: cells[7] }
                    ];

                    // Formateamos las fechas a YYYY-MM-DD
                    const cleanVencimientos = digitMapping.map(v => ({
                        ultimo_digito_ruc: v.digitos,
                        fecha_vencimiento: parseSunatDate(v.fecha, year, periodo)
                    })).filter(v => v.fecha_vencimiento !== null);

                    if (cleanVencimientos.length > 0) {
                        structuredResults.push({
                            periodo_tributario: periodo,
                            vencimientos: cleanVencimientos
                        });
                    }
                }
            });
        });

        if (structuredResults.length === 0) {
            return { error: 'No se pudo estructurar la tabla. Verifique si SUNAT cambió el diseño.' };
        }

        return { data: structuredResults };

    } catch (error: any) {
        return { error: error.message };
    }
}

/**
 * Guarda los datos scrapeados en la tabla sunat_vencimientos de Supabase.
 */
export async function syncSunatSchedule(data: any[]) {
    const supabase = createSupabaseServerClient(true);
    
    try {
        // 1. Aplanar los datos para insertar fila por fila
        const rowsToInsert: any[] = [];
        data.forEach(item => {
            item.vencimientos.forEach((v: any) => {
                rowsToInsert.push({
                    periodo_tributario: item.periodo_tributario,
                    ultimo_digito_ruc: v.ultimo_digito_ruc,
                    fecha_vencimiento: v.fecha_vencimiento
                });
            });
        });

        if (rowsToInsert.length === 0) throw new Error("No hay datos válidos para sincronizar.");

        // 2. Limpiar datos existentes del mismo año para evitar duplicados
        // Extraemos los periodos únicos (ej: "Ene-2026")
        const periods = [...new Set(rowsToInsert.map(r => r.periodo_tributario))];
        
        await supabase
            .from('sunat_vencimientos')
            .delete()
            .in('periodo_tributario', periods);

        // 3. Insertar los nuevos datos
        const { error } = await supabase
            .from('sunat_vencimientos')
            .insert(rowsToInsert);

        if (error) throw error;

        return { success: true, count: rowsToInsert.length };

    } catch (error: any) {
        console.error("Error en sincronización:", error);
        return { error: error.message };
    }
}
