
'use server';

import { createSupabaseServerClient } from "@/lib/supabaseClient";
import { startOfMonth, endOfMonth, format, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { revalidatePath } from "next/cache";

export async function getTaxReport(year: number, month: number) {
    const supabase = createSupabaseServerClient();
    const masterSupabase = createSupabaseServerClient(true);
    const targetDate = new Date(year, month - 1);
    const startDate = startOfMonth(targetDate);
    const endDate = endOfMonth(targetDate);

    try {
        // 1. Obtener ventas del mes (Incluyendo nuevos estados y detracciones)
        const { data: sales } = await supabase
            .from('FACTURACION_SUNAT')
            .select('id, fecha_emision, serie_correlativo, cliente_nombre, subtotal, igv, total, tipo_comprobante, detraccion_monto, estado_igv, estado_detraccion')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString())
            .in('tipo_comprobante', ['01', '03', '07']);

        // 2. Obtener compras del mes (Incluyendo estados)
        const { data: purchases } = await supabase
            .from('facturacion_compras')
            .select('id, fecha_emision, serie_correlativo, proveedor_razon_social, subtotal, igv, total, estado_igv')
            .gte('fecha_emision', startDate.toISOString())
            .lte('fecha_emision', endDate.toISOString());

        let salesBase = 0, salesIgv = 0, salesTotal = 0;
        const salesDetails = (sales || []).map((doc: any) => {
            const factor = doc.tipo_comprobante === '07' ? -1 : 1;
            salesBase += (doc.subtotal || 0) * factor;
            salesIgv += (doc.igv || 0) * factor;
            salesTotal += (doc.total || 0) * factor;
            return {
                id: doc.id,
                date: doc.fecha_emision,
                type: doc.tipo_comprobante === '01' ? 'Factura' : (doc.tipo_comprobante === '03' ? 'Boleta' : 'N.Crédito'),
                document: doc.serie_correlativo,
                cliente: doc.cliente_nombre,
                base: (doc.subtotal || 0) * factor,
                igv: (doc.igv || 0) * factor,
                total: (doc.total || 0) * factor,
                detraccion_monto: (doc.detraccion_monto || 0) * factor,
                estado_igv: doc.estado_igv,
                estado_detraccion: doc.estado_detraccion
            };
        });

        let purchasesBase = 0, purchasesIgv = 0, purchasesTotal = 0;
        const purchasesDetails = (purchases || []).map((doc: any) => {
            // Nota: Aquí asumimos que NC de compras también se guardan en esta tabla con montos negativos si aplica
            purchasesBase += doc.subtotal || 0;
            purchasesIgv += doc.igv || 0;
            purchasesTotal += doc.total || 0;
            return {
                id: doc.id,
                date: doc.fecha_emision,
                document: doc.serie_correlativo,
                proveedor: doc.proveedor_razon_social,
                base: doc.subtotal || 0,
                igv: doc.igv || 0,
                total: doc.total || 0,
                estado_igv: doc.estado_igv
            };
        });

        // 3. Vencimientos (Mantenemos lógica original)
        let dueDate: string | null = null;
        let prevDueDate: string | null = null;
        let rucMissing = false;
        let hasVencimientosData = false;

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
            const prevPeriod = formatPeriodo(subMonths(startDate, 1));
            const { data: vencimientos } = await supabase.from('sunat_vencimientos').select('*').in('periodo_tributario', [currentPeriod, prevPeriod]);
            if (vencimientos) {
                const current = vencimientos.find(v => v.periodo_tributario === currentPeriod && v.ultimo_digito_ruc.includes(lastDigit));
                const prev = vencimientos.find(v => v.periodo_tributario === prevPeriod && v.ultimo_digito_ruc.includes(lastDigit));
                if (current) { dueDate = current.fecha_vencimiento; hasVencimientosData = true; }
                if (prev) prevDueDate = prev.fecha_vencimiento;
            }
        }

        return {
            summary: {
                sales: { base: salesBase, igv: salesIgv, total: salesTotal },
                purchases: { base: purchasesBase, igv: purchasesIgv, total: purchasesTotal },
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

export async function updateSalesStatus(id: number, field: 'estado_igv' | 'estado_detraccion', value: string | null) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('FACTURACION_SUNAT')
            .update({ [field]: value })
            .eq('id', id);
        if (error) throw error;
        revalidatePath('/app/reports/taxes');
        return { success: true };
    } catch (e: any) {
        return { error: e.message };
    }
}

export async function updatePurchasesStatus(id: number, value: string | null) {
    const supabase = createSupabaseServerClient(true);
    try {
        const { error } = await supabase
            .from('facturacion_compras')
            .update({ estado_igv: value })
            .eq('id', id);
        if (error) throw error;
        revalidatePath('/app/reports/taxes');
        return { success: true };
    } catch (e: any) {
        return { error: e.message };
    }
}
