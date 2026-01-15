
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { startOfMonth, endOfMonth, format } from 'date-fns';
import { es } from 'date-fns/locale';

export async function getTaxReport(year: number, month: number) {
    const supabase = createSupabaseServerClient();
    const startDate = startOfMonth(new Date(year, month - 1));
    const endDate = endOfMonth(new Date(year, month - 1));

    try {
        // 1. Obtener Ventas y Notas de Crédito de FACTURACION_SUNAT
        const { data: salesAndCreditNotes, error: salesError } = await supabase
            .from('FACTURACION_SUNAT')
            .select('serie_correlativo, fecha_emision, cliente_nombre, subtotal, igv, total, tipo_comprobante')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString())
            .in('tipo_comprobante', ['01', '03', '07']); // 01: Factura, 03: Boleta, 07: Nota de Crédito

        if (salesError) {
            console.error('Error fetching sales:', salesError);
            throw new Error(`Error al obtener ventas: ${salesError.message}`);
        }

        // 2. Obtener Compras de facturacion_compras
        const { data: purchases, error: purchasesError } = await supabase
            .from('facturacion_compras')
            .select('serie_correlativo, fecha_emision, proveedor_razon_social, subtotal, igv, total')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString());

        if (purchasesError) {
            console.error('Error fetching purchases:', purchasesError);
            throw new Error(`Error al obtener compras: ${purchasesError.message}`);
        }
        
        // 3. Lógica de cálculo de impuestos (sin cambios)
        let salesBase = 0, salesIgv = 0, salesTotal = 0;
        const salesDetails = [];

        for (const doc of salesAndCreditNotes || []) {
            const factor = doc.tipo_comprobante === '07' ? -1 : 1;
            salesBase += (doc.subtotal || 0) * factor;
            salesIgv += (doc.igv || 0) * factor;
            salesTotal += (doc.total || 0) * factor;

            salesDetails.push({
                date: doc.fecha_emision,
                type: doc.tipo_comprobante === '01' ? 'Factura' : (doc.tipo_comprobante === '03' ? 'Boleta' : 'N.Crédito'),
                document: doc.serie_correlativo,
                client: doc.cliente_nombre,
                base: (doc.subtotal || 0) * factor,
                igv: (doc.igv || 0) * factor,
                total: (doc.total || 0) * factor,
            });
        }
        
        let purchasesBase = 0, purchasesIgv = 0, purchasesTotal = 0;
        const purchasesDetails = (purchases || []).map(doc => {
            purchasesBase += doc.subtotal || 0;
            purchasesIgv += doc.igv || 0;
            purchasesTotal += doc.total || 0;
            
            return {
                date: doc.fecha_emision,
                type: 'Factura',
                document: doc.serie_correlativo,
                provider: doc.proveedor_razon_social,
                base: doc.subtotal || 0,
                igv: doc.igv || 0,
                total: doc.total || 0,
            };
        });
        
        const igvToPay = salesIgv - purchasesIgv;
        
        // 4. NUEVA LÓGICA: Obtener fecha de vencimiento
        let dueDate: string | null = null;
        let rucMissing = false;
        const { data: configData } = await supabase.from('sunat_config').select('ruc').single();
        
        if (!configData?.ruc) {
            rucMissing = true;
        } else {
            const lastDigit = configData.ruc.slice(-1);
            
            // Se obtienen todos los vencimientos para filtrar en código y ser más flexible
            const { data: vencimientos } = await supabase
                .from('sunat_vencimientos')
                .select('periodo_tributario, ultimo_digito_ruc, fecha_vencimiento');
            
            if (vencimientos) {
                const targetMonthStr = format(new Date(year, month - 1), 'MMMM', { locale: es }).toLowerCase();
                
                const dueDateRow = vencimientos.find(v => {
                    const periodoLower = v.periodo_tributario?.toLowerCase() || '';
                    const rucDigitsText = v.ultimo_digito_ruc || '';
                    
                    const yearMatch = periodoLower.includes(String(year));
                    const monthMatch = periodoLower.includes(targetMonthStr);
                    const digitMatch = rucDigitsText.includes(lastDigit);

                    return yearMatch && monthMatch && digitMatch;
                });
                
                if (dueDateRow) {
                    dueDate = dueDateRow.fecha_vencimiento;
                }
            }
        }

        // 5. Devolver todos los datos juntos
        return {
            summary: {
                sales: { base: salesBase, igv: salesIgv, total: salesTotal },
                purchases: { base: purchasesBase, igv: purchasesIgv, total: purchasesTotal },
                igvToPay: igvToPay,
            },
            details: {
                sales: salesDetails,
                purchases: purchasesDetails,
            },
            dueDate: dueDate,
            rucMissing: rucMissing,
        };

    } catch (error: any) {
        console.error('Error in getTaxReport:', error);
        return { error: `Ocurrió un error en el servidor: ${error.message}` };
    }
}
