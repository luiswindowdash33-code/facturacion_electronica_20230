'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from "@/components/ui/pagination";
import { Loader2, Search, RefreshCw, AlertTriangle, CalendarDays, TrendingUp, ShoppingBag, CheckCircle2, AlertCircle, Clock, ArrowUpDown, Info } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { getTaxReport, syncSunatScheduleByYear } from './actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

interface ReportData {
    summary: {
        sales: { base: number, igv: number, total: number };
        purchases: { base: number, igv: number, total: number };
        currentMonthIgvResult: number;
        carryoverBalance: number;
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
    const [error, setError] = useState<string | null>(null);
    
    const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
    const [selectedMonth, setSelectedMonth] = useState<string>(String(new Date().getMonth() + 1));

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
                toast({ variant: 'destructive', title: 'Error de Sincronización', description: result.error });
            } else {
                toast({ title: '¡Éxito!', description: `El cronograma de SUNAT para el año ${selectedYear} ha sido actualizado correctamente.` });
                await handleGenerateReport();
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error Inesperado', description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };
    
    const formatCurrency = (amount: number) => `S/ ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const checkIsDatePast = (dateStr: string | null) => {
        if (!dateStr) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        try {
            const dueDate = new Date(dateStr + 'T00:00:00');
            return dueDate < today;
        } catch (e) { return false; }
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8 max-w-7xl mx-auto w-full">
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
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Reporte de Impuestos</h1>
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-lg border shadow-sm">
                        <Select value={selectedYear} onValueChange={setSelectedYear}>
                            <SelectTrigger className="w-[100px] h-8 border-none bg-transparent focus:ring-0"><SelectValue /></SelectTrigger>
                            <SelectContent>{yearsList.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                        </Select>
                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-[120px] h-8 border-none bg-transparent focus:ring-0 capitalize"><SelectValue /></SelectTrigger>
                            <SelectContent>{monthsList.map(m => <SelectItem key={m.value} value={String(m.value)} className="capitalize">{m.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Button onClick={handleGenerateReport} disabled={isLoading || isSyncing} size="sm" className="h-8 rounded-md px-4 font-bold">
                            {isLoading ? <Loader2 className="h-3 w-3 animate-spin"/> : <Search className="h-3 w-3 mr-2"/>}
                            Consultar
                        </Button>
                    </div>
                </div>
            </header>

            {isLoading && (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
                    <p className="text-sm font-medium text-slate-500 animate-pulse">Analizando documentos tributarios...</p>
                </div>
            )}

            {error && (
                <div className="bg-red-50 border-2 border-red-200 p-4 rounded-xl flex items-center gap-3 text-red-800">
                    <AlertTriangle className="h-5 w-5" />
                    <p className="font-bold">{error}</p>
                </div>
            )}
            
            {reportData && !isLoading && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
                    
                    <section className="space-y-3">
                        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">1. Cronograma de Vencimientos</h2>

                        {reportData.rucMissing ? (
                            <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-center gap-3 text-red-800 text-xs">
                                <AlertCircle className="h-4 w-4" />
                                <p>RUC no configurado. Ingréselo en <Link href="/app/empresas/configuracion-sunat" className="font-bold underline">Configuración SUNAT</Link> para ver sus fechas exactas.</p>
                            </div>
                        ) : !reportData.hasVencimientosData ? (
                            <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                                    <p className="text-sm font-bold text-amber-800 dark:text-amber-200 uppercase">Cargar datos del cronograma oficial</p>
                                </div>
                                <Button onClick={handleSyncCronograma} disabled={isSyncing} variant="default" size="sm" className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md">
                                    {isSyncing ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <RefreshCw className="h-3 w-3 mr-2" />}
                                    Actualizar Cronograma {selectedYear}
                                </Button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Card className={cn(
                                    "border-none shadow-md transition-all duration-300 h-24",
                                    checkIsDatePast(reportData.dueDate) ? "bg-red-600" : "bg-emerald-600"
                                )}>
                                    <CardContent className="p-4 flex items-center justify-between text-white h-full">
                                        <div className="space-y-0.5">
                                            <p className="text-[10px] font-black uppercase tracking-widest opacity-80">Vencimiento Periodo Actual</p>
                                            <p className="text-2xl font-black tabular-nums">
                                                {format(new Date(reportData.dueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es })}
                                            </p>
                                        </div>
                                        <div className="h-12 w-12 rounded-xl flex items-center justify-center bg-white/20">
                                            {checkIsDatePast(reportData.dueDate) ? <AlertCircle className="h-6 w-6" /> : <CalendarDays className="h-6 w-6" />}
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card className={cn(
                                    "border-none shadow-md transition-all duration-300 h-24",
                                    checkIsDatePast(reportData.prevDueDate) ? "bg-red-500" : "bg-emerald-500"
                                )}>
                                    <CardContent className="p-4 flex items-center justify-between text-white h-full">
                                        <div className="space-y-0.5">
                                            <p className="text-[10px] font-bold uppercase tracking-tight opacity-80">Vencimiento Mes Anterior</p>
                                            <p className="text-xl font-bold tabular-nums">
                                                {reportData.prevDueDate ? format(new Date(reportData.prevDueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es }) : "—"}
                                            </p>
                                        </div>
                                        <div className="h-10 w-10 bg-white/10 rounded-full flex items-center justify-center">
                                            <Clock className="h-5 w-5" />
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">2. Resumen Tributario Mensual</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                            <SummaryCard title="Ventas (DÉBITO FISCAL)" base={reportData.summary.sales.base} igv={reportData.summary.sales.igv} total={reportData.summary.sales.total} icon={TrendingUp} color="blue" />
                            <SummaryCard title="Compras (CRÉDITO FISCAL)" base={reportData.summary.purchases.base} igv={reportData.summary.purchases.igv} total={reportData.summary.purchases.total} icon={ShoppingBag} color="green" />
                            
                            <Card className={cn(
                                "border shadow-md overflow-hidden transition-all duration-500 h-[140px]",
                                reportData.summary.currentMonthIgvResult - reportData.summary.carryoverBalance > 0 
                                    ? "border-primary" 
                                    : "border-emerald-500"
                            )}>
                                <div className={cn("px-4 py-2 flex flex-row items-center justify-between", 
                                    reportData.summary.currentMonthIgvResult - reportData.summary.carryoverBalance > 0 ? "bg-primary/10" : "bg-emerald-50")}>
                                    <CardTitle className="text-[10px] font-black uppercase text-slate-700">Liquidación de Impuestos</CardTitle>
                                    <TrendingUp className={cn("h-4 w-4", reportData.summary.currentMonthIgvResult - reportData.summary.carryoverBalance > 0 ? "text-primary" : "text-emerald-600")} />
                                </div>
                                <CardContent className="p-4 h-[100px] flex items-center">
                                    <div className="grid grid-cols-2 gap-4 w-full items-center">
                                        {/* Lado Izquierdo: Desglose Informativo (Filtros Claros) */}
                                        <div className="space-y-2 border-r pr-4 border-slate-100">
                                            <div className="space-y-0.5">
                                                <p className="text-[10px] font-black text-slate-700 uppercase leading-none">Arrastre Anterior</p>
                                                <p className="text-sm font-bold text-blue-600 tabular-nums">
                                                    {formatCurrency(reportData.summary.carryoverBalance)}
                                                </p>
                                            </div>
                                            <Separator className="bg-slate-100" />
                                            <div className="space-y-0.5">
                                                <p className="text-[10px] font-black text-slate-700 uppercase leading-none">Resultado Final</p>
                                                <p className={cn("text-sm font-black tabular-nums", (reportData.summary.currentMonthIgvResult - reportData.summary.carryoverBalance) > 0 ? "text-slate-900" : "text-emerald-600")}>
                                                    {formatCurrency(Math.abs(reportData.summary.currentMonthIgvResult - reportData.summary.carryoverBalance))}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Lado Derecho: Monto del Mes (Highlight) */}
                                        <div className="text-right pl-2">
                                            <p className="text-[10px] font-black text-slate-700 uppercase mb-1">
                                                {reportData.summary.currentMonthIgvResult > 0 
                                                    ? "IGV A PAGAR DEL MES" 
                                                    : "IGV A FAVOR DEL MES"}
                                            </p>
                                            <p className={cn("text-2xl font-black tabular-nums leading-none tracking-tighter", 
                                                reportData.summary.currentMonthIgvResult > 0 ? "text-primary" : "text-emerald-600")}>
                                                {formatCurrency(Math.abs(reportData.summary.currentMonthIgvResult))}
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </section>

                    <div className="space-y-8">
                        <DetailsTable title="Desglose de Ventas y Notas de Crédito" data={reportData.details.sales} label="Cliente" />
                        <DetailsTable title="Desglose de Facturas de Compra" data={reportData.details.purchases} label="Proveedor" />
                    </div>
                </div>
            )}
        </div>
    );
}

function SummaryCard({ title, base, igv, total, icon: LucideIcon, color }: { title: string, base: number, igv: number, total: number, icon: React.ElementType, color: 'blue' | 'green' }) {
    const config = {
        blue: { text: 'text-blue-600', bg: 'bg-blue-50/50', border: 'border-blue-100' },
        green: { text: 'text-emerald-600', bg: 'bg-emerald-50/50', border: 'border-emerald-100' },
    };
    return (
        <Card className={cn("border shadow-sm overflow-hidden h-[140px]", config[color].border)}>
            <CardHeader className={cn("px-4 py-2 flex flex-row items-center justify-between space-y-0", config[color].bg)}>
                <CardTitle className="text-[10px] font-black uppercase text-slate-700">{title}</CardTitle>
                <LucideIcon className={cn("h-4 w-4", config[color].text)} />
            </CardHeader>
            <CardContent className="p-4 space-y-3">
                <div className="flex justify-between items-center"><span className="text-[10px] text-slate-700 font-black uppercase">Base Imponible</span><span className="text-xs font-mono font-medium">{base.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between items-center border-t border-dashed pt-2"><span className="text-[10px] font-black text-slate-700 uppercase">IGV (18%)</span><span className={cn("text-base font-black tabular-nums leading-none", config[color].text)}>S/ {igv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between items-center pt-1"><span className="text-[9px] font-black text-slate-400 uppercase">Total Bruto</span><span className="text-[10px] font-bold text-slate-500">{total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
            </CardContent>
        </Card>
    );
}

function DetailsTable({ title, data, label }: { title: string, data: any[], label: string }) {
    const [sortConfig, setSortConfig] = useState<{ key: string, dir: 'asc' | 'desc' } | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 20;

    const sortedItems = useMemo(() => {
        let items = [...data];
        if (sortConfig) {
            items.sort((a, b) => {
                const key = sortConfig.key === label ? label.toLowerCase() : sortConfig.key;
                const valA = a[key] ?? '';
                const valB = b[key] ?? '';
                if (valA < valB) return sortConfig.dir === 'asc' ? -1 : 1;
                if (valA > valB) return sortConfig.dir === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return items;
    }, [data, sortConfig, label]);

    const totalPages = Math.ceil(sortedItems.length / itemsPerPage);
    const paginatedItems = sortedItems.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleSort = (key: string) => {
        setSortConfig(prev => ({ key, dir: prev?.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));
    };

    return (
        <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 px-1">{title}</h3>
            <Card className="overflow-hidden border shadow-sm">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-900 hover:bg-slate-800">
                                <TableHead className="text-white text-[10px] font-bold uppercase h-10 px-4">Fecha</TableHead>
                                <TableHead className="text-white p-0">
                                    <Button variant="ghost" onClick={() => handleSort('document')} className="text-white hover:bg-slate-700 h-10 w-full justify-start text-[10px] font-bold uppercase px-4">
                                        Documento <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                                <TableHead className="text-white p-0">
                                    <Button variant="ghost" onClick={() => handleSort(label)} className="text-white hover:bg-slate-700 h-10 w-full justify-start text-[10px] font-bold uppercase px-4">
                                        {label} <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                                <TableHead className="text-white text-right text-[10px] font-bold uppercase p-0">
                                    <Button variant="ghost" onClick={() => handleSort('total')} className="text-white hover:bg-slate-700 h-10 w-full justify-end text-[10px] font-bold uppercase px-4">
                                        Total <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedItems.length === 0 ? (
                                <TableRow><TableCell colSpan={4} className="h-20 text-center text-slate-400 text-xs italic">Sin registros.</TableCell></TableRow>
                            ) : paginatedItems.map((item, i) => (
                                <TableRow key={i} className={cn("hover:bg-slate-50", item.total < 0 && 'bg-red-50/30 text-red-600')}>
                                    <TableCell className="py-2 text-xs px-4">{format(new Date(item.date), 'dd/MM/yy')}</TableCell>
                                    <TableCell className="py-2 text-xs font-mono px-4">{item.document}</TableCell>
                                    <TableCell className="py-2 text-xs font-medium px-4">{item[label.toLowerCase()]}</TableCell>
                                    <TableCell className="py-2 text-right text-xs font-bold tabular-nums px-4">{item.total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
                <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 border-t">
                    <div className="text-xs text-muted-foreground font-medium">
                        Página {currentPage} de {totalPages || 1} (Total: {data.length} registros)
                    </div>
                    {totalPages > 1 && (
                        <Pagination className="w-auto mx-0">
                            <PaginationContent>
                                <PaginationItem>
                                    <PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }} className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''} />
                                </PaginationItem>
                                <PaginationItem>
                                    <PaginationNext href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''} />
                                </PaginationItem>
                            </PaginationContent>
                        </Pagination>
                    )}
                </div>
            </Card>
        </div>
    );
}
