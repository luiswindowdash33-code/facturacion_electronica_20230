'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
    Loader2, Search, RefreshCw, AlertTriangle, CalendarDays, 
    TrendingUp, ShoppingBag, CheckCircle2, AlertCircle, Clock, 
    Trash2, Save, Wallet, ArrowRightLeft, FileCheck, Plus, Minus, Info, FileText, Receipt, FileMinus
} from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { getTaxReport, syncSunatScheduleByYear, updateSalesStatus, updatePurchasesStatus } from './actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ReportData {
    summary: {
        sales: { base: number, igv: number, total: number };
        purchases: { base: number, igv: number, total: number };
    };
    details: {
        sales: any[];
        purchases: any[];
    };
    dueDate: string | null;
    prevDueDate: string | null;
    rucMissing: boolean;
    hasVencimientosData: boolean;
}

const yearsList = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() + 1 - i);
const monthsList = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: format(new Date(0, i), 'MMMM', { locale: es }) }));

export default function TaxesReportPage() {
    const { toast } = useToast();
    const [reportData, setReportData] = useState<ReportData | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    
    const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
    const [selectedMonth, setSelectedMonth] = useState<string>(String(new Date().getMonth() + 1));
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

    const toggleRow = (id: number) => {
        const newSet = new Set(expandedRows);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setExpandedRows(newSet);
    };

    const [revertDialog, setRevertDialog] = useState<{ open: boolean, id: number, type: 'sales_igv' | 'sales_det' | 'purchases_igv' }>({ open: false, id: 0, type: 'sales_igv' });

    const handleGenerateReport = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const result = await getTaxReport(parseInt(selectedYear), parseInt(selectedMonth));
            if (result.error) throw new Error(result.error);
            setReportData(result as ReportData);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSyncCronograma = async () => {
        setIsSyncing(true);
        try {
            const result = await syncSunatScheduleByYear(parseInt(selectedYear));
            if (result.error) {
                toast({ variant: 'destructive', title: 'Error', description: result.error });
            } else {
                toast({ title: '¡Éxito!', description: `Cronograma ${selectedYear} actualizado.` });
                await handleGenerateReport();
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };

    const handleUpdateStatus = async (id: number, type: 'sales_igv' | 'sales_det' | 'purchases_igv', value: string | null) => {
        setUpdatingId(`${id}-${type}`);
        let result;
        if (type === 'sales_igv') result = await updateSalesStatus(id, 'estado_igv', value);
        else if (type === 'sales_det') result = await updateSalesStatus(id, 'estado_detraccion', value);
        else result = await updatePurchasesStatus(id, value);

        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Actualizado', description: 'Estado tributario guardado.' });
            await handleGenerateReport();
        }
        setUpdatingId(null);
        setRevertDialog({ ...revertDialog, open: false });
    };
    
    const formatCurrency = (amount: number) => `S/ ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const checkIsDatePast = (dateStr: string | null) => {
        if (!dateStr) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        try { const dueDate = new Date(dateStr + 'T00:00:00'); return dueDate < today; } catch (e) { return false; }
    };

    const liquidation = useMemo(() => {
        if (!reportData) return { 
            igvVentasPendiente: 0, 
            igvComprasDisponible: 0, 
            detraccionDisponible: 0, 
            netoPagar: 0,
            counts: {
                sales: { f: 0, b: 0, nc: 0 },
                purchases: { f: 0, nc: 0 },
                detractions: 0
            }
        };
        
        const pendingSales = reportData.details.sales.filter(s => !s.estado_igv);
        const igvVentasPendiente = pendingSales.reduce((acc, s) => acc + s.igv, 0);
        const salesCounts = pendingSales.reduce((acc, s) => {
            if (s.type === '01') acc.f++;
            else if (s.type === '03') acc.b++;
            else if (s.type === '07') acc.nc++;
            return acc;
        }, { f: 0, b: 0, nc: 0 });

        const availablePurchases = reportData.details.purchases.filter(p => !p.estado_igv);
        const igvComprasDisponible = availablePurchases.reduce((acc, p) => acc + (p.igv_soles || p.igv), 0);
        const purchaseCounts = availablePurchases.reduce((acc, p) => {
            if (p.type === '01') acc.f++;
            else if (p.type === '07') acc.nc++;
            return acc;
        }, { f: 0, nc: 0 });

        const availableDetractions = reportData.details.sales.filter(s => s.detraccion_monto > 0 && !s.estado_detraccion);
        const detraccionDisponible = availableDetractions.reduce((acc, s) => acc + s.detraccion_monto, 0);
        const detractionsCount = availableDetractions.length;

        const netoPagar = igvVentasPendiente - igvComprasDisponible - detraccionDisponible;
        
        return { 
            igvVentasPendiente, 
            igvComprasDisponible, 
            detraccionDisponible, 
            netoPagar,
            counts: {
                sales: salesCounts,
                purchases: purchaseCounts,
                detractions: detractionsCount
            }
        };
    }, [reportData]);

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8 max-w-full mx-auto w-full text-foreground">
             <header className="flex flex-col gap-2">
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><Link href="/app/dashboard">Dashboard</Link></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><span className="text-muted-foreground">Reportes</span></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reporte de Impuestos</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
                    <h1 className="text-3xl font-bold tracking-tight">Reporte Fiscal Detallado</h1>
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border shadow-sm">
                        <Select value={selectedYear} onValueChange={setSelectedYear}>
                            <SelectTrigger className="w-[100px] h-9 border-none bg-transparent font-bold"><SelectValue /></SelectTrigger>
                            <SelectContent>{yearsList.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                        </Select>
                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-[130px] h-9 border-none bg-transparent font-bold capitalize"><SelectValue /></SelectTrigger>
                            <SelectContent>{monthsList.map(m => <SelectItem key={m.value} value={String(m.value)} className="capitalize">{m.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Button onClick={handleGenerateReport} disabled={isLoading} size="sm" className="h-9 rounded-lg px-6 font-black uppercase tracking-tighter">
                            {isLoading ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4 mr-2"/>}
                            Consultar
                        </Button>
                    </div>
                </div>
            </header>

            {reportData && !isLoading && (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    <Card className="lg:col-span-1 border-primary/20 shadow-md">
                        <CardHeader className="pb-2 bg-primary/5">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2"><CalendarDays className="h-4 w-4"/> Vencimientos</CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-4">
                            {reportData.rucMissing ? (
                                <p className="text-[10px] text-red-600 font-bold bg-red-50 p-2 rounded border border-red-100">RUC NO CONFIGURADO</p>
                            ) : !reportData.hasVencimientosData ? (
                                <Button onClick={handleSyncCronograma} disabled={isSyncing} variant="outline" className="w-full text-[10px] font-black uppercase h-12 border-dashed">
                                    {isSyncing ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <RefreshCw className="mr-2 h-3 w-3 mr-2" />}
                                    Cargar Cronograma {selectedYear}
                                </Button>
                            ) : (
                                <>
                                    <div className={cn("p-3 rounded-xl text-white flex flex-col", checkIsDatePast(reportData.dueDate) ? "bg-red-600" : "bg-emerald-600")}>
                                        <span className="text-[9px] font-black uppercase opacity-80">Vence este mes</span>
                                        <span className="text-base font-black tabular-nums">{format(new Date(reportData.dueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es })}</span>
                                    </div>
                                    <div className="flex items-center gap-3 p-2 bg-muted/50 rounded-lg border">
                                        <Clock className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-bold text-muted-foreground uppercase">Anterior</span>
                                            <span className="text-xs font-bold">{reportData.prevDueDate ? format(new Date(reportData.prevDueDate + 'T00:00:00'), "dd MMM", { locale: es }) : "—"}</span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-3 border-slate-900 bg-slate-900 text-white shadow-xl">
                        <CardHeader className="pb-0 border-b border-white/10 bg-white/5">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-slate-400">Panel de Liquidación (Equivalente en Soles)</CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start text-center md:text-left">
                                {/* SECCIÓN VENTAS */}
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-red-400 uppercase tracking-tighter">IGV Ventas Pendiente</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.igvVentasPendiente)}</p>
                                    <div className="flex flex-col gap-1 mt-2">
                                        {liquidation.counts.sales.f > 0 && <span className="text-[11px] font-bold text-red-200">● {liquidation.counts.sales.f} Facturas</span>}
                                        {liquidation.counts.sales.b > 0 && <span className="text-[11px] font-bold text-red-200">● {liquidation.counts.sales.b} Boletas</span>}
                                        {liquidation.counts.sales.nc > 0 && <span className="text-[11px] font-bold text-red-300">● {liquidation.counts.sales.nc} Notas de Crédito</span>}
                                    </div>
                                </div>
                                
                                {/* SECCIÓN COMPRAS */}
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-tighter">(-) Compras Disponible</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.igvComprasDisponible)}</p>
                                    <div className="flex flex-col gap-1 mt-2">
                                        {liquidation.counts.purchases.f > 0 && <span className="text-[11px] font-bold text-emerald-200">● {liquidation.counts.purchases.f} Facturas</span>}
                                        {liquidation.counts.purchases.nc > 0 && <span className="text-[11px] font-bold text-emerald-300">● {liquidation.counts.purchases.nc} Notas de Crédito</span>}
                                    </div>
                                </div>

                                {/* SECCIÓN DETRACCIONES */}
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-blue-400 uppercase tracking-tighter">(-) Detracciones Dispo.</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.detraccionDisponible)}</p>
                                    <div className="flex mt-2">
                                        {liquidation.counts.detractions > 0 && <span className="text-[11px] font-bold text-blue-200">● {liquidation.counts.detractions} Depósitos BN</span>}
                                    </div>
                                </div>

                                <div className="bg-white/10 p-4 rounded-2xl border border-white/20 text-center">
                                    <p className="text-[10px] font-black uppercase mb-1 tracking-tighter">{liquidation.netoPagar > 0 ? "TOTAL A PAGAR SUNAT" : "SALDO A FAVOR DEL MES"}</p>
                                    <p className={cn("text-3xl font-black tabular-nums tracking-tighter", liquidation.netoPagar > 0 ? "text-primary" : "text-emerald-400")}>
                                        {formatCurrency(Math.abs(liquidation.netoPagar))}
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {reportData && !isLoading && (
                <Tabs defaultValue="ventas" className="w-full">
                    <TabsList className="grid grid-cols-3 w-full max-lg h-14 bg-slate-200/60 dark:bg-slate-800/60 p-1.5 rounded-2xl shadow-inner border border-slate-300/50 dark:border-slate-700/50">
                        <TabsTrigger 
                            value="ventas" 
                            className="rounded-xl font-black uppercase text-[11px] tracking-tight transition-all duration-300 data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-xl data-[state=active]:scale-[1.02]"
                        >
                            <TrendingUp className="h-4 w-4 mr-2"/> Ventas
                        </TabsTrigger>
                        <TabsTrigger 
                            value="compras" 
                            className="rounded-xl font-black uppercase text-[11px] tracking-tight transition-all duration-300 data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-xl data-[state=active]:scale-[1.02]"
                        >
                            <ShoppingBag className="h-4 w-4 mr-2"/> Compras
                        </TabsTrigger>
                        <TabsTrigger 
                            value="detracciones" 
                            className="rounded-xl font-black uppercase text-[11px] tracking-tight transition-all duration-300 data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-xl data-[state=active]:scale-[1.02]"
                        >
                            <Wallet className="h-4 w-4 mr-2"/> Detracciones
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="ventas" className="mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">FECHA</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">TIPO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">COMPROBANTE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">CLIENTE / RAZÓN SOCIAL</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">BASE IMPONIBLE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IGV / IPM</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IMPORTE TOTAL</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">MONEDA</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">CDP MODIFICADO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ESTADO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ACCIÓN</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.sales.map((item) => (
                                        <TableRow key={item.id} className={cn("hover:bg-muted/30", item.type === '07' && "bg-red-50/50")}>
                                            <TableCell className="font-medium text-[10px] py-3">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="text-center font-bold text-[10px]">{item.type}</TableCell>
                                            <TableCell className="text-[10px] font-mono font-bold">{item.document}</TableCell>
                                            <TableCell className="text-[10px] font-bold uppercase truncate max-w-[150px]">{item.cliente}</TableCell>
                                            <TableCell className={cn("text-right font-bold tabular-nums text-[11px]", item.base < 0 && "text-red-600")}>{item.base.toFixed(2)}</TableCell>
                                            <TableCell className={cn("text-right font-black tabular-nums text-[11px]", item.igv < 0 && "text-red-600")}>{item.igv.toFixed(2)}</TableCell>
                                            <TableCell className={cn("text-right font-black tabular-nums text-[11px]", item.total < 0 && "text-red-600")}>{item.total.toFixed(2)}</TableCell>
                                            <TableCell className="text-center text-[10px] font-bold">{item.moneda}</TableCell>
                                            <TableCell className="text-[10px] font-mono text-muted-foreground">{item.doc_afectado || '—'}</TableCell>
                                            <TableCell className="text-center">
                                                <Badge className={cn("font-black text-[9px] py-0.5 px-2", item.estado_igv === 'PAGADO' ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-red-100 text-red-700 border-red-200")}>{item.estado_igv || 'PENDIENTE'}</Badge>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_igv === 'PAGADO' ? (
                                                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'sales_igv' })}><Trash2 className="h-4 w-4" /></Button>
                                                ) : (
                                                    <Button size="sm" variant="outline" className="h-7 border-primary text-primary font-bold text-[9px] px-2" disabled={updatingId === `${item.id}-sales_igv`} onClick={() => handleUpdateStatus(item.id, 'sales_igv', 'PAGADO')}>
                                                        {updatingId === `${item.id}-sales_igv` ? <Loader2 className="h-3 w-3 animate-spin"/> : 'GUARDAR'}
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>

                    <TabsContent value="compras" className="mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">FECHA</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">TIPO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">COMPROBANTE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">PROVEEDOR / RAZÓN SOCIAL</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">BASE IMPONIBLE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IGV / IPM</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IMPORTE TOTAL</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">MONEDA</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">CDP MODIFICADO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ESTADO</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ACCIÓN</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.purchases.map((item) => (
                                        <React.Fragment key={item.id}>
                                            <TableRow className={cn("hover:bg-muted/30", item.type === '07' && "bg-red-50/50")}>
                                                <TableCell className="font-medium text-[10px] py-3 flex items-center gap-2">
                                                    {item.moneda === 'USD' && (
                                                        <Button variant="ghost" size="icon" className="h-5 w-5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100" onClick={() => toggleRow(item.id)}>
                                                            {expandedRows.has(item.id) ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                                        </Button>
                                                    )}
                                                    {format(new Date(item.date), 'dd/MM/yyyy')}
                                                </TableCell>
                                                <TableCell className="text-center font-bold text-[10px]">{item.type}</TableCell>
                                                <TableCell className="text-[10px] font-mono font-bold">{item.document}</TableCell>
                                                <TableCell className="text-[10px] font-bold uppercase truncate max-w-[150px]">{item.proveedor}</TableCell>
                                                <TableCell className={cn("text-right font-bold tabular-nums text-[11px]", item.base < 0 && "text-red-600")}>{item.base.toFixed(2)}</TableCell>
                                                <TableCell className={cn("text-right font-black tabular-nums text-[11px]", item.igv < 0 && "text-red-600")}>{item.igv.toFixed(2)}</TableCell>
                                                <TableCell className={cn("text-right font-black tabular-nums text-[11px]", item.total < 0 && "text-red-600")}>{item.total.toFixed(2)}</TableCell>
                                                <TableCell className="text-center text-[10px] font-bold">{item.moneda}</TableCell>
                                                <TableCell className="text-[10px] font-mono text-muted-foreground">{item.doc_afectado || '—'}</TableCell>
                                                <TableCell className="text-center">
                                                    <Badge className={cn("font-black text-[9px] py-0.5 px-2", item.estado_igv === 'USADO' ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-blue-100 text-blue-700 border-blue-200")}>{item.estado_igv || 'DISPONIBLE'}</Badge>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    {item.estado_igv === 'USADO' ? (
                                                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'purchases_igv' })}><Trash2 className="h-4 w-4" /></Button>
                                                    ) : (
                                                        <Button size="sm" variant="outline" className="h-7 border-emerald-600 text-emerald-600 font-bold text-[9px] px-2" disabled={updatingId === `${item.id}-purchases_igv`} onClick={() => handleUpdateStatus(item.id, 'purchases_igv', 'USADO')}>
                                                            {updatingId === `${item.id}-purchases_igv` ? <Loader2 className="h-3 w-3 animate-spin"/> : 'MARCAR'}
                                                        </Button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                            {item.moneda === 'USD' && expandedRows.has(item.id) && (
                                                <TableRow className="bg-indigo-50/30 border-l-4 border-indigo-400 animate-in fade-in slide-in-from-top-1 duration-200">
                                                    <TableCell className="text-[10px] font-black text-indigo-600 py-2"><div className="flex items-center gap-1"><ArrowRightLeft className="h-3 w-3" /> CONVERSIÓN</div></TableCell>
                                                    <TableCell className="text-center font-bold text-[10px]">{item.type}</TableCell>
                                                    <TableCell className="text-[10px] font-mono font-bold opacity-50">{item.document}</TableCell>
                                                    <TableCell className="text-[10px] font-bold uppercase truncate max-w-[150px] opacity-50">{item.proveedor}</TableCell>
                                                    <TableCell className="text-right font-black tabular-nums text-indigo-700 text-[11px]">{item.base_soles.toFixed(2)}</TableCell>
                                                    <TableCell className="text-right font-black tabular-nums text-indigo-700 text-[11px]">{item.igv_soles.toFixed(2)}</TableCell>
                                                    <TableCell className="text-right font-black tabular-nums text-indigo-700 text-[11px]">{item.total_soles.toFixed(2)}</TableCell>
                                                    <TableCell className="text-center font-black text-indigo-600 text-[10px]">PEN</TableCell>
                                                    <TableCell className="text-[10px] font-mono text-muted-foreground opacity-50">{item.doc_afectado || '—'}</TableCell>
                                                    <TableCell colSpan={2} className="text-[9px] text-indigo-500 font-bold text-center">
                                                        TC Aplicado: {item.tipo_cambio.toFixed(3)}
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </React.Fragment>
                                    ))}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>

                    <TabsContent value="detracciones" className="mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">FECHA VENTA</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">COMPROBANTE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">BASE IMPONIBLE</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IGV / IPM</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">IMPORTE TOTAL</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">MONTO DETRACCIÓN</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ESTADO BN</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center">ACCIÓN</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.sales.filter(s => s.detraccion_monto > 0).map((item) => (
                                        <TableRow key={item.id} className="hover:bg-muted/30">
                                            <TableCell className="font-medium text-[10px] py-3">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="text-[10px] font-mono font-bold">{item.document}</TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-[11px]">{item.base.toFixed(2)}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-[11px]">{item.igv.toFixed(2)}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-[11px]">{item.total.toFixed(2)}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-sm text-blue-600">{formatCurrency(item.detraccion_monto)}</TableCell>
                                            <TableCell className="text-center">
                                                <Badge className={cn("font-black text-[9px] py-1 px-3", item.estado_detraccion === 'USADO' ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-blue-100 text-blue-700 border-blue-200")}>{item.estado_detraccion || 'DISPONIBLE'}</Badge>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_detraccion === 'USADO' ? (
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'sales_det' })}><Trash2 className="h-4 w-4" /></Button>
                                                ) : (
                                                    <Button size="sm" variant="outline" className="h-8 border-blue-600 text-blue-600 font-bold text-[10px] px-2" disabled={updatingId === `${item.id}-sales_det`} onClick={() => handleUpdateStatus(item.id, 'sales_det', 'USADO')}>
                                                        {updatingId === `${item.id}-sales_det` ? <Loader2 className="h-3 w-3 animate-spin"/> : <Save className="h-3 w-3 mr-1"/>} MARCAR
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>
                </Tabs>
            )}

            <AlertDialog open={revertDialog.open} onOpenChange={(open) => setRevertDialog(p => ({...p, open}))}>
                <AlertDialogContent className="rounded-2xl border-2">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-red-600 uppercase font-black tracking-tighter"><AlertTriangle className="h-6 w-6" /> Advertencia de Reversión</AlertDialogTitle>
                        <AlertDialogDescription className="text-slate-700 font-medium pt-2">Al eliminar esta acción, el comprobante volverá al estado de <strong>PENDIENTE / DISPONIBLE</strong>. Esto afectará el cálculo de tu liquidación mensual.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-4">
                        <AlertDialogCancel className="rounded-xl font-bold">Cancelar</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700 text-white rounded-xl font-black uppercase text-[10px]" onClick={() => handleUpdateStatus(revertDialog.id, revertDialog.type, null)}>Confirmar y Liberar</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
