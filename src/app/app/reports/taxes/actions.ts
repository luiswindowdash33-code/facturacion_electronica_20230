
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { startOfMonth, endOfMonth, format, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import * as cheerio from 'cheerio';

/**
 * Sincroniza el cronograma desde la web oficial de SUNAT de forma dinámica según el año.
 */
export async function syncSunatScheduleByYear(year: number) {
    const supabase = createSupabaseServerClient(true);
    try {
        const url = `https://www.sunat.gob.pe/orientacion/cronogramas/${year}/cObligacionMensual${year}.html`;
        
        const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            cache: 'no-store'
        });
        
        if (!response.ok) throw new Error(`La web de SUNAT para el año ${year} no está disponible.`);

        const html = await response.text();
        const $ = cheerio.load(html);
        const rowsToInsert: any[] = [];
        const monthKeys = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

        $('table').each((_, table) => {
            $(table).find('tr').each((__, tr) => {
                const cells = $(tr).find('td').map((___, td) => $(td).text().trim()).get();
                if (cells.length >= 8) {
                    const firstCell = cells[0].toLowerCase();
                    const isMonthRow = monthKeys.some(m => firstCell.includes(m));

                    if (isMonthRow) {
                        const monthAbbr = firstCell.substring(0, 3);
                        const formattedPeriodo = monthAbbr.charAt(0).toUpperCase() + monthAbbr.slice(1).replace('.', '') + "-" + year;
                        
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
                            const dateText = cells[m.idx];
                            if (dateText && dateText.length >= 3) {
                                const cleanDate = dateText.replace(/[*.]/g, '').replace(/\s+/g, ' ').trim();
                                const parts = cleanDate.split(' ');
                                if (parts.length >= 2) {
                                    const day = parts[0].padStart(2, '0');
                                    const monthsMap: { [key: string]: string } = {
                                        'ene': '01', 'feb': '02', 'mar': '03', 'abr': '04', 'may': '05', 'jun': '06',
                                        'jul': '07', 'ago': '08', 'set': '09', 'sep': '09', 'oct': '10', 'nov': '11', 'dic': '12'
                                    };
                                    const monthPart = parts[1].substring(0, 3).toLowerCase();
                                    const monthNum = monthsMap[monthPart];
                                    if (monthNum) {
                                        let targetYear = year;
                                        if (firstCell.includes('dic') && monthNum === '01') targetYear++;
                                        rowsToInsert.push({
                                            periodo_tributario: formattedPeriodo,
                                            ultimo_digito_ruc: m.digito,
                                            fecha_vencimiento: `${targetYear}-${monthNum}-${day}`
                                        });
                                    }
                                }
                            }
                        });
                    }
                }
            });
        });

        if (rowsToInsert.length > 0) {
            const periods = [...new Set(rowsToInsert.map(r => r.periodo_tributario))];
            await supabase.from('sunat_vencimientos').delete().in('periodo_tributario', periods);
            await supabase.from('sunat_vencimientos').insert(rowsToInsert);
        }

        return { success: true, count: rowsToInsert.length };
    } catch (e: any) {
        return { error: e.message };
    }
}

/**
 * Helper para obtener el saldo neto de IGV de un mes específico
 */
async function getNetIgvForMonth(supabase: any, date: Date) {
    const start = startOfMonth(date);
    const end = endOfMonth(date);

    const { data: sales } = await supabase
        .from('FACTURACION_SUNAT')
        .select('igv, tipo_comprobante')
        .gte('fecha_emision', start.toISOString())
        .lte('fecha_emision', end.toISOString())
        .in('tipo_comprobante', ['01', '03', '07']);

    const { data: purchases } = await supabase
        .from('facturacion_compras')
        .select('igv')
        .gte('fecha_emision', start.toISOString())
        .lte('fecha_emision', end.toISOString());

    let sIgv = 0;
    (sales || []).forEach((s: any) => {
        const factor = s.tipo_comprobante === '07' ? -1 : 1;
        sIgv += (s.igv || 0) * factor;
    });

    let pIgv = 0;
    (purchases || []).forEach((p: any) => {
        pIgv += p.igv || 0;
    });

    return sIgv - pIgv;
}

export async function getTaxReport(year: number, month: number) {
    const supabase = createSupabaseServerClient();
    const masterSupabase = createSupabaseServerClient(true);
    const targetDate = new Date(year, month - 1);
    const startDate = startOfMonth(targetDate);
    const endDate = endOfMonth(targetDate);

    try {
        // 1. Obtener ventas y compras del mes actual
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

        // 2. Calcular Arrastre (Saldo a Favor del mes anterior)
        const prevMonthDate = subMonths(startDate, 1);
        const prevNetIgv = await getNetIgvForMonth(supabase, prevMonthDate);
        const carryoverBalance = prevNetIgv < 0 ? Math.abs(prevNetIgv) : 0;

        let salesBase = 0, salesIgv = 0, salesTotal = 0;
        const salesDetails = (sales || []).map((doc: any) => {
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
        const purchasesDetails = (purchases || []).map((doc: any) => {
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

        const currentMonthIgvResult = salesIgv - purchasesIgv;

        // 3. Vencimientos
        let dueDate: string | null = null;
        let prevDueDate: string | null = null;
        let rucMissing = false;
        let hasVencimientosData = false;

        // MEJORA: Consulta más robusta para obtener el RUC ignorando RLS
        const { data: configs } = await masterSupabase.from('sunat_config').select('ruc').limit(1);
        const config = configs?.[0];

        if (!config?.ruc) {
            rucMissing = true;
        } else {
            const lastDigit = String(config.ruc).slice(-1);
            const formatPeriodo = (d: Date) => {
                const abbr = format(d, 'MMM', { locale: es });
                return (abbr.charAt(0).toUpperCase() + abbr.slice(1)).replace('.', '') + "-" + d.getFullYear();
            };

            const currentPeriod = formatPeriodo(startDate);
            const prevPeriod = formatPeriodo(prevMonthDate);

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
                currentMonthIgvResult,
                carryoverBalance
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
