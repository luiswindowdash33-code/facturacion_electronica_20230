'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, Receipt, ShoppingBag, CalendarDays, Settings, RefreshCw, CheckCircle2, TrendingUp, AlertCircle, Clock, ChevronDown, ArrowUpDown } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getTaxReport, syncSunatScheduleByYear } from './actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from "@/components/ui/pagination";

interface ReportData {
    summary: {
        sales: { base: number, igv: number, total: number };
        purchases: { base: number, igv: number, total: number };
        igvToPay: number;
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

const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() + 1 - i);
const months = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: format(new Date(0, i), 'MMMM', { locale: es }) }));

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

    const isDatePast = (dateStr: string | null) => {
        if (!dateStr) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const dueDate = new Date(dateStr + 'T00:00:00');
        return dueDate < today;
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
                            <SelectContent>{years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                        </Select>
                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-[120px] h-8 border-none bg-transparent focus:ring-0 capitalize"><SelectValue /></SelectTrigger>
                            <SelectContent>{months.map(m => <SelectItem key={m.value} value={String(m.value)} className="capitalize">{m.label}</SelectItem>)}</SelectContent>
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
                <Alert variant="destructive" className="border-2">
                    <AlertTriangle className="h-5 w-5" />
                    <AlertTitle className="font-bold">Atención</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            
            {reportData && !isLoading && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
                    
                    <section className="space-y-3">
                        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">1. Cronograma de Vencimientos</h2>

                        {reportData.rucMissing ? (
                            <Alert variant="destructive" className="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900">
                                <Settings className="h-4 w-4" />
                                <AlertDescription className="text-xs">
                                    RUC no configurado. Ingréselo en <Link href="/app/empresas/configuracion-sunat" className="font-bold underline">Configuración SUNAT</Link> para ver sus fechas exactas.
                                </AlertDescription>
                            </Alert>
                        ) : !reportData.hasVencimientosData ? (
                            <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                                    <p className="text-sm font-bold text-amber-800 dark:text-amber-200 uppercase">cargar datos de cronogroma de vencimeintos</p>
                                </div>
                                <Button onClick={handleSyncCronograma} disabled={isSyncing} variant="default" size="sm" className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md">
                                    {isSyncing ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <RefreshCw className="h-3 w-3 mr-2" />}
                                    Actualizar Cronograma {selectedYear}
                                </Button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Card className={cn(
                                    "border shadow-md transition-all duration-300",
                                    isDatePast(reportData.dueDate)
                                        ? "bg-red-600 border-red-700" 
                                        : "bg-green-600 border-green-700"
                                )}>
                                    <CardContent className="p-4 flex items-center justify-between">
                                        <div className="space-y-0.5 text-white">
                                            <p className="text-[10px] font-black uppercase tracking-widest opacity-80">Vencimiento Periodo Actual</p>
                                            <p className="text-2xl font-black tabular-nums">
                                                {format(new Date(reportData.dueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es })}
                                            </p>
                                        </div>
                                        <div className="h-12 w-12 rounded-xl flex items-center justify-center bg-white/20 shadow-inner">
                                            {isDatePast(reportData.dueDate) ? (
                                                <AlertCircle className="h-6 w-6 text-white" />
                                            ) : (
                                                <CalendarDays className="h-6 w-6 text-white" />
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card className={cn(
                                    "border shadow-md transition-all duration-300",
                                    isDatePast(reportData.prevDueDate)
                                        ? "bg-red-500 border-red-600" 
                                        : "bg-green-500 border-green-600"
                                )}>
                                    <CardContent className="p-4 flex items-center justify-between">
                                        <div className="space-y-0.5 text-white">
                                            <p className="text-[10px] font-bold uppercase tracking-tight opacity-80">Vencimiento Mes Anterior</p>
                                            <p className="text-xl font-bold tabular-nums">
                                                {reportData.prevDueDate ? format(new Date(reportData.prevDueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es }) : "—"}
                                            </p>
                                        </div>
                                        <div className="h-10 w-10 bg-white/10 rounded-full flex items-center justify-center">
                                            <Clock className="h-5 w-5 text-white" />
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">2. Resumen Tributario Mensual</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                            <SummaryBox title="Ventas (DÉBITO FISCAL)" base={reportData.summary.sales.base} igv={reportData.summary.sales.igv} total={reportData.summary.sales.total} icon={TrendingUp} color="blue" />
                            <SummaryBox title="Compras (CRÉDITO FISCAL)" base={reportData.summary.purchases.base} igv={reportData.summary.purchases.igv} total={reportData.summary.purchases.total} icon={ShoppingBag} color="green" />
                            
                            <Card className={cn(
                                "w-full border-2 shadow-lg overflow-hidden",
                                reportData.summary.igvToPay > 0 ? "border-primary bg-primary/5 dark:bg-primary/10" : "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20"
                            )}>
                                <div className={cn("px-4 py-2 text-center text-[10px] font-black uppercase text-white", reportData.summary.igvToPay > 0 ? "bg-primary" : "bg-emerald-500")}>
                                    Liquidación de Impuestos
                                </div>
                                <CardContent className="p-6 text-center space-y-2">
                                    <h3 className="text-xs font-bold text-slate-500 uppercase">IGV ESTIMADO A PAGAR</h3>
                                    <p className={cn("text-3xl font-black tabular-nums", reportData.summary.igvToPay > 0 ? "text-primary" : "text-emerald-600")}>
                                        {formatCurrency(Math.max(0, reportData.summary.igvToPay))}
                                    </p>
                                    {reportData.summary.igvToPay <= 0 && <Badge className="bg-emerald-500/20 text-emerald-700 border-none"><CheckCircle2 className="h-3 w-3 mr-1" /> Saldo a Favor</Badge>}
                                </CardContent>
                            </Card>
                        </div>
                    </section>

                    <div className="space-y-8">
                        <ReportDetailTable title="Desglose de Ventas y Notas de Crédito" data={reportData.details.sales} clientOrProvider="Cliente" />
                        <ReportDetailTable title="Desglose de Facturas de Compra" data={reportData.details.purchases} clientOrProvider="Proveedor" />
                    </div>
                </div>
            )}
        </div>
    );
}

function SummaryBox({ title, base, igv, total, icon: Icon, color }: { title: string, base: number, igv: number, total: number, icon: React.ElementType, color: 'blue' | 'green' }) {
    const config = {
        blue: { text: 'text-blue-600', bg: 'bg-blue-50/50', border: 'border-blue-100' },
        green: { text: 'text-emerald-600', bg: 'bg-emerald-50/50', border: 'border-emerald-100' },
    };
    return (
        <Card className={cn("border shadow-sm overflow-hidden", config[color].border)}>
            <CardHeader className={cn("px-4 py-3 flex flex-row items-center justify-between space-y-0", config[color].bg)}>
                <CardTitle className="text-xs font-black uppercase text-slate-700">{title}</CardTitle>
                <Icon className={cn("h-4 w-4", config[color].text)} />
            </CardHeader>
            <CardContent className="p-4 space-y-3">
                <div className="flex justify-between items-center"><span className="text-xs text-slate-500">Base Imponible</span><span className="text-xs font-mono font-medium">{base.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between items-center border-t pt-2"><span className="text-xs font-bold text-slate-700">IGV (18%)</span><span className={cn("text-sm font-black tabular-nums", config[color].text)}>S/ {igv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between items-center pt-1"><span className="text-[10px] font-bold text-slate-400 uppercase">Total Documentado</span><span className="text-xs font-bold text-slate-500">{total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span></div>
            </CardContent>
        </Card>
    );
}

function ReportDetailTable({ title, data, clientOrProvider }: { title: string, data: any[], clientOrProvider: 'Cliente' | 'Proveedor' }) {
    const [currentPage, setCurrentPage] = useState(1);
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
    const itemsPerPage = 20;

    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedData = useMemo(() => {
        if (!sortConfig) return data;
        const sorted = [...data];
        const { key, direction } = sortConfig;

        sorted.sort((a, b) => {
            const aValue = a[key];
            const bValue = b[key];

            if (typeof aValue === 'number' && typeof bValue === 'number') {
                return direction === 'asc' ? aValue - bValue : bValue - aValue;
            }

            const aStr = String(aValue).toLowerCase();
            const bStr = String(bValue).toLowerCase();

            if (aStr < bStr) return direction === 'asc' ? -1 : 1;
            if (aStr > bStr) return direction === 'asc' ? 1 : -1;
            return 0;
        });
        return sorted;
    }, [data, sortConfig]);

    const totalBase = data.reduce((sum, item) => sum + item.base, 0);
    const totalIgv = data.reduce((sum, item) => sum + item.igv, 0);
    const totalTotal = data.reduce((sum, item) => sum + item.total, 0);

    const totalPages = Math.ceil(data.length / itemsPerPage);
    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return sortedData.slice(start, start + itemsPerPage);
    }, [sortedData, currentPage]);
    
    const clientKey = clientOrProvider.toLowerCase();

    return (
        <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 px-1">{title}</h3>
            <Card className="overflow-hidden border shadow-sm">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-900 hover:bg-slate-800">
                                <TableHead className="text-white h-10 text-[10px] font-bold uppercase">Fecha</TableHead>
                                <TableHead className="text-white h-10 text-[10px] font-bold uppercase">Tipo</TableHead>
                                <TableHead className="text-white h-10 text-[10px] font-bold uppercase p-0">
                                    <Button variant="ghost" onClick={() => handleSort('document')} className="text-white hover:bg-slate-700 h-10 w-full justify-start text-[10px] font-bold uppercase px-4">
                                        Documento <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                                <TableHead className="text-white h-10 text-[10px] font-bold uppercase p-0">
                                    <Button variant="ghost" onClick={() => handleSort(clientKey)} className="text-white hover:bg-slate-700 h-10 w-full justify-start text-[10px] font-bold uppercase px-4">
                                        {clientOrProvider} <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                                <TableHead className="text-white h-10 text-right text-[10px] font-bold uppercase">Base Imp.</TableHead>
                                <TableHead className="text-white h-10 text-right text-[10px] font-bold uppercase">IGV</TableHead>
                                <TableHead className="text-white h-10 text-right text-[10px] font-bold uppercase p-0">
                                    <Button variant="ghost" onClick={() => handleSort('total')} className="text-white hover:bg-slate-700 h-10 w-full justify-end text-[10px] font-bold uppercase px-4">
                                        Total <ArrowUpDown className="ml-2 h-3 w-3"/>
                                    </Button>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.length === 0 ? (
                                <TableRow><TableCell colSpan={7} className="h-24 text-center text-slate-400 text-xs italic">No se registraron movimientos.</TableCell></TableRow>
                            ) : paginatedData.map((item, index) => (
                                 <TableRow key={index} className={cn("hover:bg-slate-50 dark:hover:bg-slate-800/50", item.total < 0 && 'text-red-600 bg-red-50/30')}>
                                    <TableCell className="py-2 text-xs">{format(new Date(item.date), 'dd/MM/yy')}</TableCell>
                                    <TableCell className="py-2 text-[10px] font-semibold uppercase">{item.type}</TableCell>
                                    <TableCell className="py-2 text-xs font-mono">{item.document}</TableCell>
                                    <TableCell className="py-2 text-xs max-w-[180px] truncate font-medium">{item[clientKey]}</TableCell>
                                    <TableCell className="py-2 text-right text-xs tabular-nums">{item.base.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                    <TableCell className="py-2 text-right text-xs font-bold text-primary tabular-nums">{item.igv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                    <TableCell className="py-2 text-right text-xs font-bold tabular-nums">{item.total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                         {data.length > 0 && (
                            <TableFooter className="bg-slate-50 dark:bg-slate-900/50 border-t-2">
                                <TableRow>
                                    <TableCell colSpan={4} className="h-10 text-right text-[10px] font-black uppercase">Totales del Mes</TableCell>
                                    <TableCell className="h-10 text-right text-xs font-bold tabular-nums">{totalBase.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                    <TableCell className="h-10 text-right text-xs font-black text-primary tabular-nums">{totalIgv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                    <TableCell className="h-10 text-right text-xs font-black tabular-nums">{totalTotal.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</TableCell>
                                </TableRow>
                            </TableFooter>
                        )}
                    </Table>
                </div>
                
                <div className="flex flex-col sm:flex-row items-center justify-between p-4 border-t bg-slate-50/50 dark:bg-slate-900/20 gap-4">
                    <div className="text-xs text-muted-foreground font-medium">
                        Página {currentPage} de {Math.max(1, totalPages)}. (Total: {data.length} registros)
                    </div>
                    {totalPages > 1 && (
                        <Pagination className="w-auto mx-0">
                            <PaginationContent>
                                <PaginationItem>
                                    <PaginationPrevious 
                                        href="#" 
                                        onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }}
                                        className={cn(currentPage === 1 && "pointer-events-none opacity-50", "h-8 px-2")}
                                    />
                                </PaginationItem>
                                <PaginationItem>
                                    <PaginationNext 
                                        href="#" 
                                        onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }}
                                        className={cn(currentPage === totalPages && "pointer-events-none opacity-50", "h-8 px-2")}
                                    />
                                </PaginationItem>
                            </PaginationContent>
                        </Pagination>
                    )}
                </div>
            </Card>
        </div>
    );
}
