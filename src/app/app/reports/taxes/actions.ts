'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { startOfMonth, endOfMonth, format, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import * as cheerio from 'cheerio';

/**
 * Convierte el texto de fecha de SUNAT (ej: "16 Feb") a formato YYYY-MM-DD
 * Maneja dinámicamente el cambio de año (ej: vencimientos de Dic 2026 que caen en Ene 2027)
 */
function parseSunatDate(dateText: string, periodYear: number, periodMonthName: string): string | null {
    if (!dateText || dateText.length < 3) return null;
    
    // Limpieza de caracteres especiales que SUNAT suele poner (asteriscos, puntos, espacios)
    const cleanDate = dateText.replace(/[*.]/g, '').replace(/\s+/g, ' ').trim();
    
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

        let targetYear = periodYear;
        // LÓGICA DINÁMICA: Si el periodo que estamos leyendo es Diciembre 
        // pero la fecha de vencimiento dice Enero (01), significa que es el año siguiente.
        if (periodMonthName.toLowerCase().includes('dic') && month === '01') {
            targetYear = periodYear + 1;
        }

        return `${targetYear}-${month}-${day}`;
    } catch (e) {
        return null;
    }
}

/**
 * Sincroniza el cronograma desde la web oficial de SUNAT de forma dinámica según el año.
 */
export async function syncSunatScheduleByYear(year: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        // CONSTRUCCIÓN DINÁMICA DE LA URL SEGÚN EL AÑO FILTRADO
        const url = `https://www.sunat.gob.pe/orientacion/cronogramas/${year}/cObligacionMensual${year}.html`;
        
        const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            cache: 'no-store'
        });
        
        if (!response.ok) throw new Error(`La web de SUNAT para el año ${year} no está disponible o la URL ha cambiado.`);

        const html = await response.text();
        const $ = cheerio.load(html);
        const rowsToInsert: any[] = [];
        const monthKeys = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

        // Analizamos las tablas de la página
        $('table').each((_, table) => {
            $(table).find('tr').each((__, tr) => {
                const cells = $(tr).find('td').map((___, td) => $(td).text().trim()).get();
                
                // Buscamos la estructura de la matriz oficial (8 columnas)
                if (cells.length >= 8) {
                    const firstCell = cells[0].toLowerCase();
                    const isMonthRow = monthKeys.some(m => firstCell.includes(m));

                    if (isMonthRow) {
                        const monthAbbr = firstCell.substring(0, 3);
                        // Formateamos el periodo tributario como está en tu Supabase: Ene-2026
                        const formattedPeriodo = monthAbbr.charAt(0).toUpperCase() + monthAbbr.slice(1).replace('.', '') + "-" + year;
                        
                        // Mapeo de columnas a dígitos del RUC
                        const mapping = [
                            { digito: "0", idx: 1 },
                            { digito: "1", idx: 2 },
                            { digito: "2,3", idx: 3 },
                            { digito: "4,5", idx: 4 },
                            { digito: "6,7", idx: 5 },
                            { digito: "8,9", idx: 6 },
                            { digito: "Buenos Contribuyentes", idx: 7 }
                        ];

                        mapping.forEach(m => {
                            const fecha = parseSunatDate(cells[m.idx], year, firstCell);
                            if (fecha) {
                                rowsToInsert.push({
                                    periodo_tributario: formattedPeriodo,
                                    ultimo_digito_ruc: m.digito,
                                    fecha_vencimiento: fecha
                                });
                            }
                        });
                    }
                }
            });
        });

        if (rowsToInsert.length === 0) {
            throw new Error("No se pudo extraer la información. Es posible que SUNAT haya cambiado el diseño de su página.");
        }

        // LIMPIEZA: Borramos los datos del año seleccionado antes de insertar los nuevos
        const periodsToDelete = [...new Set(rowsToInsert.map(r => r.periodo_tributario))];
        await supabase.from('sunat_vencimientos').delete().in('periodo_tributario', periodsToDelete);

        // INSERCIÓN: Guardamos todo el cronograma limpio
        const { error: insertError } = await supabase.from('sunat_vencimientos').insert(rowsToInsert);
        if (insertError) throw insertError;

        return { success: true, count: rowsToInsert.length };
    } catch (e: any) {
        console.error("Error en sincronización dinámica:", e.message);
        return { error: e.message };
    }
}

export async function getTaxReport(year: number, month: number) {
    const supabase = createSupabaseServerClient();
    const targetDate = new Date(year, month - 1);
    const startDate = startOfMonth(targetDate);
    const endDate = endOfMonth(targetDate);

    try {
        const { data: sales } = await supabase
            .from('FACTURACION_SUNAT')
            .select('*')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString())
            .in('tipo_comprobante', ['01', '03', '07']);

        const { data: purchases } = await supabase
            .from('facturacion_compras')
            .select('*')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString());

        let salesBase = 0, salesIgv = 0, salesTotal = 0;
        const salesDetails = (sales || []).map(doc => {
            const factor = doc.tipo_comprobante === '07' ? -1 : 1;
            salesBase += (doc.subtotal || 0) * factor;
            salesIgv += (doc.igv || 0) * factor;
            salesTotal += (doc.total || 0) * factor;
            return {
                date: doc.fecha_emision,
                type: doc.tipo_comprobante === '01' ? 'Factura' : (doc.tipo_comprobante === '03' ? 'Boleta' : 'N.Crédito'),
                document: doc.serie_correlativo,
                cliente: doc.cliente_nombre,
                base: (doc.subtotal || 0) * factor,
                igv: (doc.igv || 0) * factor,
                total: (doc.total || 0) * factor,
            };
        });

        let purchasesBase = 0, purchasesIgv = 0, purchasesTotal = 0;
        const purchasesDetails = (purchases || []).map(doc => {
            purchasesBase += doc.subtotal || 0;
            purchasesIgv += doc.igv || 0;
            purchasesTotal += doc.total || 0;
            return {
                date: doc.fecha_emision,
                type: 'Factura',
                document: doc.serie_correlativo,
                proveedor: doc.proveedor_razon_social,
                base: doc.subtotal || 0,
                igv: doc.igv || 0,
                total: doc.total || 0,
            };
        });

        let dueDate: string | null = null;
        let prevDueDate: string | null = null;
        let rucMissing = false;
        let hasVencimientosData = false;

        const { data: config } = await supabase.from('sunat_config').select('ruc').single();
        if (!config?.ruc) {
            rucMissing = true;
        } else {
            const lastDigit = config.ruc.slice(-1);
            const formatPeriodo = (date: Date) => {
                const abbr = format(date, 'MMM', { locale: es });
                return (abbr.charAt(0).toUpperCase() + abbr.slice(1)).replace('.', '') + "-" + date.getFullYear();
            };

            const currentPeriod = formatPeriodo(startDate);
            const prevPeriod = formatPeriodo(startOfMonth(subMonths(startDate, 1)));

            const { data: vencimientos } = await supabase
                .from('sunat_vencimientos')
                .select('*')
                .in('periodo_tributario', [currentPeriod, prevPeriod]);

            if (vencimientos && vencimientos.length > 0) {
                const current = vencimientos.find(v => v.periodo_tributario === currentPeriod && v.ultimo_digito_ruc.includes(lastDigit));
                const prev = vencimientos.find(v => v.periodo_tributario === prevPeriod && v.ultimo_digito_ruc.includes(lastDigit));
                
                if (current) {
                    dueDate = current.fecha_vencimiento;
                    hasVencimientosData = true;
                }
                if (prev) prevDueDate = prev.fecha_vencimiento;
            }
        }

        return {
            summary: {
                sales: { base: salesBase, igv: salesIgv, total: salesTotal },
                purchases: { base: purchasesBase, igv: purchasesIgv, total: purchasesTotal },
                igvToPay: salesIgv - purchasesIgv,
            },
            details: { sales: salesDetails, purchases: purchasesDetails },
            dueDate,
            prevDueDate,
            rucMissing,
            hasVencimientosData,
        };
    } catch (error: any) {
        return { error: error.message };
    }
}