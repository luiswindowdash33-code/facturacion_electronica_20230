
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
    Trash2, Save, Wallet, ArrowRightLeft, FileCheck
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

    // Estados para el Modal de Reversión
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

    // --- CÁLCULOS DE LIQUIDACIÓN EN TIEMPO REAL ---
    const liquidation = useMemo(() => {
        if (!reportData) return { igvVentasPendiente: 0, igvComprasDisponible: 0, detraccionDisponible: 0, netoPagar: 0 };
        
        const igvVentasPendiente = reportData.details.sales
            .filter(s => !s.estado_igv)
            .reduce((acc, s) => acc + s.igv, 0);
            
        const igvComprasDisponible = reportData.details.purchases
            .filter(p => !p.estado_igv)
            .reduce((acc, p) => acc + p.igv, 0);
            
        const detraccionDisponible = reportData.details.sales
            .filter(s => s.detraccion_monto > 0 && !s.estado_detraccion)
            .reduce((acc, s) => acc + s.detraccion_monto, 0);

        const netoPagar = igvVentasPendiente - igvComprasDisponible - detraccionDisponible;
        
        return { igvVentasPendiente, igvComprasDisponible, detraccionDisponible, netoPagar };
    }, [reportData]);

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8 max-w-7xl mx-auto w-full text-foreground">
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
                    <h1 className="text-3xl font-bold tracking-tight">Reporte Fiscal & Liquidación</h1>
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
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 animate-in fade-in slide-in-from-top-4 duration-500">
                    {/* SECCIÓN 1: CRONOGRAMA (INVARIABLE) */}
                    <Card className="lg:col-span-1 border-primary/20 shadow-md">
                        <CardHeader className="pb-2 bg-primary/5">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                <CalendarDays className="h-4 w-4"/> 1. Vencimientos
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-4">
                            {reportData.rucMissing ? (
                                <p className="text-[10px] text-red-600 font-bold bg-red-50 p-2 rounded border border-red-100">RUC NO CONFIGURADO</p>
                            ) : !reportData.hasVencimientosData ? (
                                <Button onClick={handleSyncCronograma} disabled={isSyncing} variant="outline" className="w-full text-[10px] font-black uppercase h-12 border-dashed">
                                    {isSyncing ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <RefreshCw className="h-3 w-3 mr-2" />}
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

                    {/* SECCIÓN NUEVA: LIQUIDACIÓN INTELIGENTE */}
                    <Card className="lg:col-span-3 border-slate-900 bg-slate-900 text-white shadow-xl overflow-hidden relative">
                         <div className="absolute top-0 right-0 p-8 opacity-10"><Wallet className="h-32 w-32" /></div>
                        <CardHeader className="pb-0 border-b border-white/10 bg-white/5">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-slate-400">Panel de Liquidación en Tiempo Real</CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-red-400 uppercase">IGV Ventas Pendiente</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.igvVentasPendiente)}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-emerald-400 uppercase">(-) Compras Disponible</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.igvComprasDisponible)}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-blue-400 uppercase">(-) Detracciones Disponibles</p>
                                    <p className="text-2xl font-black tabular-nums">{formatCurrency(liquidation.detraccionDisponible)}</p>
                                </div>
                                <div className="bg-white/10 p-4 rounded-2xl border border-white/20 text-center">
                                    <p className="text-[10px] font-black uppercase mb-1">{liquidation.netoPagar > 0 ? "TOTAL A PAGAR SUNAT" : "SALDO A FAVOR DEL MES"}</p>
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
                    <TabsList className="grid grid-cols-3 w-full max-w-md h-12 bg-muted/50 p-1 rounded-xl">
                        <TabsTrigger value="ventas" className="rounded-lg font-black uppercase text-[10px]"><TrendingUp className="h-3 w-3 mr-2"/> Ventas & IGV</TabsTrigger>
                        <TabsTrigger value="compras" className="rounded-lg font-black uppercase text-[10px]"><ShoppingBag className="h-3 w-3 mr-2"/> Compras & Crédito</TabsTrigger>
                        <TabsTrigger value="detracciones" className="rounded-lg font-black uppercase text-[10px]"><Wallet className="h-3 w-3 mr-2"/> Detracciones</TabsTrigger>
                    </TabsList>

                    <TabsContent value="ventas" className="mt-6 space-y-4">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">Fecha</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">Comprobante</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">Monto IGV</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-40">Estado de Pago</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-24">Acción</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.sales.map((item) => (
                                        <TableRow key={item.id} className={cn("hover:bg-muted/30", item.igv < 0 && "bg-red-50/50")}>
                                            <TableCell className="font-medium text-xs py-3">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="text-xs font-mono font-bold">{item.document}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-sm">{formatCurrency(item.igv)}</TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_igv === 'PAGADO' ? (
                                                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black text-[10px] py-1 px-3">PAGADO</Badge>
                                                ) : (
                                                    <Badge variant="destructive" className="font-black text-[10px] py-1 px-3">PENDIENTE</Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_igv === 'PAGADO' ? (
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'sales_igv' })}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="outline" className="h-8 border-primary text-primary font-bold text-[10px]" disabled={updatingId === `${item.id}-sales_igv`} onClick={() => handleUpdateStatus(item.id, 'sales_igv', 'PAGADO')}>
                                                        {updatingId === `${item.id}-sales_igv` ? <Loader2 className="h-3 w-3 animate-spin"/> : <Save className="h-3 w-3 mr-1"/>} GUARDAR
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>

                    <TabsContent value="compras" className="mt-6 space-y-4">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">Fecha</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">Documento</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">Crédito Fiscal (IGV)</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-40">Uso en Liquidación</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-24">Acción</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.purchases.map((item) => (
                                        <TableRow key={item.id} className="hover:bg-muted/30">
                                            <TableCell className="font-medium text-xs py-3">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="text-xs font-mono font-bold">{item.document}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-sm text-emerald-600">{formatCurrency(item.igv)}</TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_igv === 'USADO' ? (
                                                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black text-[10px] py-1 px-3">USADO</Badge>
                                                ) : (
                                                    <Badge variant="outline" className="border-emerald-500 text-emerald-600 font-black text-[10px] py-1 px-3 uppercase">Disponible</Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_igv === 'USADO' ? (
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'purchases_igv' })}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="outline" className="h-8 border-emerald-600 text-emerald-600 font-bold text-[10px]" disabled={updatingId === `${item.id}-purchases_igv`} onClick={() => handleUpdateStatus(item.id, 'purchases_igv', 'USADO')}>
                                                        {updatingId === `${item.id}-purchases_igv` ? <Loader2 className="h-3 w-3 animate-spin"/> : <Save className="h-3 w-3 mr-1"/>} MARCAR
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>

                    <TabsContent value="detracciones" className="mt-6 space-y-4">
                        <Card className="border-none shadow-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-800">
                                        <TableHead className="text-white text-[10px] font-black uppercase h-12">Fecha Venta</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase">Comprobante</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-right">Monto Detracción</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-40">Estado en BN</TableHead>
                                        <TableHead className="text-white text-[10px] font-black uppercase text-center w-24">Acción</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reportData.details.sales.filter(s => s.detraccion_monto > 0).map((item) => (
                                        <TableRow key={item.id} className="hover:bg-muted/30">
                                            <TableCell className="font-medium text-xs py-3">{format(new Date(item.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="text-xs font-mono font-bold">{item.document}</TableCell>
                                            <TableCell className="text-right font-black tabular-nums text-sm text-blue-600">{formatCurrency(item.detraccion_monto)}</TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_detraccion === 'USADO' ? (
                                                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black text-[10px] py-1 px-3">USADO</Badge>
                                                ) : (
                                                    <Badge variant="outline" className="border-blue-500 text-blue-600 font-black text-[10px] py-1 px-3 uppercase">Disponible</Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {item.estado_detraccion === 'USADO' ? (
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={() => setRevertDialog({ open: true, id: item.id, type: 'sales_det' })}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="outline" className="h-8 border-blue-600 text-blue-600 font-bold text-[10px]" disabled={updatingId === `${item.id}-sales_det`} onClick={() => handleUpdateStatus(item.id, 'sales_det', 'USADO')}>
                                                        {updatingId === `${item.id}-sales_det` ? <Loader2 className="h-3 w-3 animate-spin"/> : <Save className="h-3 w-3 mr-1"/>} MARCAR
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {reportData.details.sales.filter(s => s.detraccion_monto > 0).length === 0 && (
                                        <TableRow><TableCell colSpan={5} className="h-24 text-center text-xs italic text-muted-foreground">No hay ventas con detracción este mes.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </Card>
                    </TabsContent>
                </Tabs>
            )}

            {/* MODAL DE REVERSIÓN CON ADVERTENCIA */}
            <AlertDialog open={revertDialog.open} onOpenChange={(open) => setRevertDialog(p => ({...p, open}))}>
                <AlertDialogContent className="rounded-2xl border-2">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-red-600 uppercase font-black tracking-tighter">
                            <AlertTriangle className="h-6 w-6" /> Advertencia de Reversión
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-slate-700 font-medium pt-2">
                            Al eliminar esta acción, el comprobante volverá al estado de <strong>PENDIENTE / DISPONIBLE</strong>. 
                            Esto afectará directamente el cálculo de tu liquidación mensual.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="pt-4">
                        <AlertDialogCancel className="rounded-xl font-bold">Cancelar</AlertDialogCancel>
                        <AlertDialogAction 
                            className="bg-red-600 hover:bg-red-700 text-white rounded-xl font-black uppercase text-[10px]"
                            onClick={() => handleUpdateStatus(revertDialog.id, revertDialog.type, null)}
                        >
                            Confirmar y Liberar
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
