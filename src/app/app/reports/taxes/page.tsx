'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, Receipt, FileText, ShoppingBag, ArrowRight, CalendarDays, Settings, RefreshCw, CheckCircle2 } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getTaxReport, syncSunatScheduleByYear } from './actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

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
                toast({ variant: 'destructive', title: 'Error de Robot', description: result.error });
            } else {
                toast({ title: '¡Éxito!', description: `Cronograma ${selectedYear} actualizado. Re-generando reporte...` });
                await handleGenerateReport();
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };
    
    const formatCurrency = (amount: number) => `S/ ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
             <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><Link href="/app/dashboard">Dashboard</Link></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reportes</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reporte de Impuestos</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Impuestos (IGV)</h1>
                <p className="text-muted-foreground">Calcula tu IGV a pagar y consulta tus fechas límite de SUNAT.</p>
            </header>
            
            <Card className="bg-slate-900 border-none shadow-xl">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <div className="grid gap-2 flex-1 w-full">
                            <label className="text-white text-xs font-bold uppercase">Año de Ejercicio</label>
                            <Select value={selectedYear} onValueChange={setSelectedYear}>
                                <SelectTrigger className="bg-slate-800 border-slate-700 text-white"><SelectValue /></SelectTrigger>
                                <SelectContent>{years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 flex-1 w-full">
                            <label className="text-white text-xs font-bold uppercase">Mes a Declarar</label>
                            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                                <SelectTrigger className="bg-slate-800 border-slate-700 text-white"><SelectValue /></SelectTrigger>
                                <SelectContent>{months.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <Button onClick={handleGenerateReport} disabled={isLoading || isSyncing} className="w-full md:w-auto h-10 px-8 bg-primary hover:bg-primary/90 text-white font-bold">
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Search className="mr-2 h-4 w-4"/>}
                            Generar Reporte
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {isLoading && (
                <div className="flex flex-col items-center justify-center h-64 text-center">
                    <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
                    <p className="mt-4 text-lg font-semibold animate-pulse text-primary">Calculando impuestos y consultando SUNAT...</p>
                </div>
            )}

            {error && (
                <Alert variant="destructive" className="border-2">
                    <AlertTriangle className="h-5 w-5" />
                    <AlertTitle className="font-bold">Error en el Reporte</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            
            {reportData && !isLoading && (
                <div className="space-y-6 animate-in fade-in duration-500">
                    {/* SECCIÓN DE VENCIMIENTOS INTELIGENTE */}
                    <div className="grid grid-cols-1 md:grid-cols-1 gap-4">
                        {reportData.rucMissing ? (
                            <Alert variant="destructive" className="bg-red-50 border-red-200">
                                <Settings className="h-5 w-5 text-red-600" />
                                <AlertTitle className="text-red-800 font-bold uppercase">RUC no configurado</AlertTitle>
                                <AlertDescription className="text-red-700">
                                    Por favor ingrese el RUC de su empresa en <Link href="/app/empresas/configuracion-sunat" className="font-bold underline">Configuración SUNAT</Link> para ver sus fechas de vencimiento.
                                </AlertDescription>
                            </Alert>
                        ) : !reportData.hasVencimientosData ? (
                            <Alert variant="default" className="bg-amber-50 border-amber-200 border-2 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 p-6">
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-amber-100 rounded-full">
                                        <AlertTriangle className="h-6 w-6 text-amber-600" />
                                    </div>
                                    <div>
                                        <AlertTitle className="text-amber-900 font-black uppercase text-base">cargar datos de cronogroma de vencimeintos</AlertTitle>
                                        <AlertDescription className="text-amber-800 text-sm font-medium">
                                            No se encontraron fechas oficiales de la SUNAT para el año {selectedYear} en el sistema.
                                        </AlertDescription>
                                    </div>
                                </div>
                                <Button onClick={handleSyncCronograma} disabled={isSyncing} className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-6 shadow-lg">
                                    {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                                    Actualizar Cronograma SUNAT
                                </Button>
                            </Alert>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <Card className="border-l-8 border-l-primary bg-primary/5 shadow-md">
                                    <CardContent className="p-6">
                                        <div className="flex items-center justify-between">
                                            <div className="space-y-1">
                                                <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">Vencimiento Actual</p>
                                                <h3 className="text-lg font-bold text-primary">{months.find(m => m.value.toString() === selectedMonth)?.label} {selectedYear}</h3>
                                            </div>
                                            <CalendarDays className="h-10 w-10 text-primary/40" />
                                        </div>
                                        <div className="mt-4">
                                            {reportData.dueDate ? (
                                                <p className="text-3xl font-black text-slate-900 dark:text-white">
                                                    {format(new Date(reportData.dueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es })}
                                                </p>
                                            ) : <Badge variant="destructive">Sin fecha</Badge>}
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card className="border-l-8 border-l-slate-400 bg-slate-50 shadow-md opacity-90">
                                    <CardContent className="p-6">
                                        <div className="flex items-center justify-between">
                                            <div className="space-y-1">
                                                <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">Vencimiento Anterior</p>
                                                <h3 className="text-lg font-bold text-slate-600">Período Previo</h3>
                                            </div>
                                            <CheckCircle2 className="h-10 w-10 text-slate-300" />
                                        </div>
                                        <div className="mt-4">
                                            {reportData.prevDueDate ? (
                                                <p className="text-2xl font-bold text-slate-500">
                                                    {format(new Date(reportData.prevDueDate + 'T00:00:00'), "dd MMM yyyy", { locale: es })}
                                                </p>
                                            ) : <span className="text-slate-400 italic">No registrado</span>}
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <SummaryBox title="Ventas (IGV Débito)" base={reportData.summary.sales.base} igv={reportData.summary.sales.igv} total={reportData.summary.sales.total} icon={FileText} color="blue" />
                        <div className="flex items-center justify-center text-4xl text-muted-foreground font-light hidden md:flex">-</div>
                        <SummaryBox title="Compras (IGV Crédito)" base={reportData.summary.purchases.base} igv={reportData.summary.purchases.igv} total={reportData.summary.purchases.total} icon={ShoppingBag} color="green" />
                    </div>

                    <div className="flex flex-col items-center justify-center py-8">
                        <ArrowRight className="h-10 w-10 text-muted-foreground rotate-90 md:rotate-0 mb-4"/>
                        <Card className={cn(
                            "p-8 w-full max-w-md text-center border-4 shadow-2xl",
                            reportData.summary.igvToPay > 0 ? "border-primary bg-primary/10" : "border-green-500 bg-green-50"
                        )}>
                            <h3 className="text-xl font-bold text-foreground">IGV ESTIMADO A PAGAR</h3>
                            <p className={cn(
                                "text-5xl font-black mt-2",
                                reportData.summary.igvToPay > 0 ? "text-primary" : "text-green-600"
                            )}>
                                {formatCurrency(Math.max(0, reportData.summary.igvToPay))}
                            </p>
                            {reportData.summary.igvToPay <= 0 && (
                                <p className="text-green-700 font-bold mt-2 flex items-center justify-center gap-2">
                                    <CheckCircle2 className="h-5 w-5" /> Tienes Crédito a Favor
                                </p>
                            )}
                        </Card>
                    </div>

                    <ReportDetailTable title="Desglose de Ventas y N.C." data={reportData.details.sales} clientOrProvider="Cliente" />
                    <ReportDetailTable title="Desglose de Compras" data={reportData.details.purchases} clientOrProvider="Proveedor" />
                </div>
            )}
        </div>
    );
}

function SummaryBox({ title, base, igv, total, icon: Icon, color }: { title: string, base: number, igv: number, total: number, icon: React.ElementType, color: 'blue' | 'green' }) {
    const colorClasses = {
        blue: { text: 'text-blue-600', border: 'border-blue-200', bg: 'bg-blue-50' },
        green: { text: 'text-green-600', border: 'border-green-200', bg: 'bg-green-50' },
    };
    return (
        <div className={cn("p-6 rounded-xl border shadow-sm", colorClasses[color].border, colorClasses[color].bg)}>
            <div className="flex items-center gap-3 mb-4">
                <Icon className={cn("h-7 w-7", colorClasses[color].text)} />
                <h3 className="font-bold text-lg text-foreground">{title}</h3>
            </div>
            <div className="space-y-2 text-sm">
                <div className="flex justify-between text-muted-foreground font-medium">
                    <span>Base Imponible:</span>
                    <span className="text-foreground">S/ {base.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-base border-t pt-2">
                    <span>IGV (18%):</span>
                    <span className={colorClasses[color].text}>S/ {igv.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 mt-2 pt-2 text-muted-foreground font-bold">
                    <span>Total Doc:</span>
                    <span>S/ {total.toFixed(2)}</span>
                </div>
            </div>
        </div>
    );
}

function ReportDetailTable({ title, data, clientOrProvider }: { title: string, data: any[], clientOrProvider: 'Cliente' | 'Proveedor' }) {
     const totalBase = data.reduce((sum, item) => sum + item.base, 0);
     const totalIgv = data.reduce((sum, item) => sum + item.igv, 0);
     const totalTotal = data.reduce((sum, item) => sum + item.total, 0);
    
    return (
        <Card className="overflow-hidden border-none shadow-lg">
            <CardHeader className="bg-slate-100 dark:bg-slate-800">
                <CardTitle className="text-lg font-bold">{title}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50 dark:bg-slate-900">
                            <TableHead className="font-bold">Fecha</TableHead>
                            <TableHead className="font-bold">Tipo</TableHead>
                            <TableHead className="font-bold">Documento</TableHead>
                            <TableHead className="font-bold">{clientOrProvider}</TableHead>
                            <TableHead className="text-right font-bold">Base Imp.</TableHead>
                            <TableHead className="text-right font-bold text-primary">IGV</TableHead>
                            <TableHead className="text-right font-bold">Total</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length === 0 ? (
                            <TableRow><TableCell colSpan={7} className="h-32 text-center text-muted-foreground italic">No se registraron movimientos en este período.</TableCell></TableRow>
                        ) : data.map((item, index) => (
                             <TableRow key={index} className={cn(item.total < 0 && 'text-red-600 bg-red-50 dark:bg-red-900/20')}>
                                <TableCell className="text-xs">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                <TableCell className="text-xs font-semibold">{item.type}</TableCell>
                                <TableCell className="text-xs font-mono">{item.document}</TableCell>
                                <TableCell className="text-xs max-w-[200px] truncate font-medium">{item[clientOrProvider.toLowerCase()]}</TableCell>
                                <TableCell className="text-right text-xs">S/ {item.base.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-xs font-bold text-primary">S/ {item.igv.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-xs font-bold">S/ {item.total.toFixed(2)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                     {data.length > 0 && (
                        <TableFooter className="bg-slate-50 dark:bg-slate-900 border-t-2">
                            <TableRow>
                                <TableCell colSpan={4} className="text-right font-black text-sm uppercase">Totales del Período</TableCell>
                                <TableCell className="text-right font-bold text-sm">S/ {totalBase.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-black text-sm text-primary">S/ {totalIgv.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-bold text-sm">S/ {totalTotal.toFixed(2)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </CardContent>
        </Card>
    );
}