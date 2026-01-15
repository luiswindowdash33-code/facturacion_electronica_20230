

'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, Receipt, FileText, ShoppingBag, ArrowRight, UploadCloud, FileUp, CalendarDays, Settings } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getTaxReport } from './actions';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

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
    rucMissing: boolean;
    hasVencimientosData: boolean;
}

const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);
const months = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: format(new Date(0, i), 'MMMM', { locale: es }) }));

export default function TaxesReportPage() {
    const { toast } = useToast();
    const [reportData, setReportData] = useState<ReportData | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
    const [selectedMonth, setSelectedMonth] = useState<string>(String(new Date().getMonth() + 1));
    
    const [cronogramaFile, setCronogramaFile] = useState<File | null>(null);
    const [isUploadingCronograma, setIsUploadingCronograma] = useState(false);

    const handleGenerateReport = async () => {
        setIsLoading(true);
        setError(null);
        setReportData(null);
        
        try {
            const result = await getTaxReport(parseInt(selectedYear), parseInt(selectedMonth));
            if (result.error) {
                throw new Error(result.error);
            }
            setReportData(result as ReportData);
        } catch (e: any) {
            setError(e.message || "Ocurrió un error al generar el reporte.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleUploadCronograma = async () => {
        if (!cronogramaFile) {
        toast({ variant: 'destructive', title: 'Error', description: 'No ha seleccionado ningún archivo PDF.' });
        return;
        }
        setIsUploadingCronograma(true);
        
        const webhookUrl = process.env.NEXT_PUBLIC_N8N_CRONOGRAMA_WEBHOOK_URL;
        if (!webhookUrl) {
        toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La URL del webhook de n8n no está configurada.' });
        setIsUploadingCronograma(false);
        return;
        }

        const reader = new FileReader();
        reader.readAsDataURL(cronogramaFile);
        reader.onload = async () => {
        const base64File = reader.result as string;

        try {
            const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                file: {
                data: base64File,
                fileName: cronogramaFile.name,
                mimeType: cronogramaFile.type,
                }
            }),
            });

            if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `Error del webhook: ${response.statusText}`);
            }
            
            toast({ title: 'Éxito', description: 'El cronograma ha sido enviado para su procesamiento. Los datos se actualizarán en breve.' });
            setCronogramaFile(null);

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error al Enviar', description: `No se pudo enviar el archivo a n8n: ${error.message}` });
        } finally {
            setIsUploadingCronograma(false);
        }
        };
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
                <p className="text-muted-foreground">Calcula tu IGV a pagar basado en tu registro de compras y ventas del período.</p>
            </header>
            
            <Card className="bg-slate-900">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <div className="grid gap-2 flex-1 w-full">
                            <label htmlFor="year-select" className="text-white">Año</label>
                            <Select value={selectedYear} onValueChange={setSelectedYear}>
                                <SelectTrigger id="year-select" className="bg-slate-800 border-slate-700 text-white"><SelectValue /></SelectTrigger>
                                <SelectContent>{years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 flex-1 w-full">
                            <label htmlFor="month-select" className="text-white">Mes</label>
                            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                                <SelectTrigger id="month-select" className="bg-slate-800 border-slate-700 text-white"><SelectValue /></SelectTrigger>
                                <SelectContent>{months.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <Button onClick={handleGenerateReport} disabled={isLoading} className="w-full md:w-auto">
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Search className="mr-2 h-4 w-4"/>}
                            Generar Reporte
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary"/> Cronograma de Vencimientos</CardTitle>
                    <CardDescription>Importe el cronograma de pagos de SUNAT en formato PDF para obtener recordatorios automáticos.</CardDescription>
                </CardHeader>
                <CardContent className="grid sm:grid-cols-2 gap-4 items-end">
                    <div className="space-y-2">
                        <Label>Archivo de Cronograma (.pdf)</Label>
                         <div className="flex items-center gap-2">
                            <Label htmlFor="cronograma-file" className="flex items-center gap-2 h-10 px-4 py-2 bg-secondary text-secondary-foreground rounded-md cursor-pointer hover:bg-secondary/80">
                                <UploadCloud className="h-4 w-4"/>
                                <span>Seleccionar PDF</span>
                            </Label>
                            <Input id="cronograma-file" type="file" accept=".pdf" onChange={(e) => setCronogramaFile(e.target.files?.[0] || null)} className="hidden"/>
                            {cronogramaFile && <span className="text-sm text-muted-foreground truncate">{cronogramaFile.name}</span>}
                        </div>
                    </div>
                    <Button onClick={handleUploadCronograma} disabled={!cronogramaFile || isUploadingCronograma}>
                        {isUploadingCronograma ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileUp className="mr-2 h-4 w-4" />}
                        Importar Cronograma
                    </Button>
                </CardContent>
            </Card>

            {isLoading && (
                <div className="flex flex-col items-center justify-center h-64 text-center">
                    <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
                    <p className="mt-4 text-lg font-semibold">Generando reporte...</p>
                </div>
            )}

            {error && (
                <div className="text-center p-8 bg-red-50 border border-red-200 rounded-lg">
                    <AlertTriangle className="h-12 w-12 text-destructive mx-auto mb-4" />
                    <h2 className="text-xl font-semibold text-destructive">Error al Generar Reporte</h2>
                    <p className="text-muted-foreground mt-2">{error}</p>
                </div>
            )}
            
            {reportData && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Resumen del Período</CardTitle>
                            <CardDescription>Cálculo de IGV basado en los registros de {months.find(m => m.value.toString() === selectedMonth)?.label} {selectedYear}.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {reportData.rucMissing && (
                                <Alert variant="destructive" className="mb-4">
                                    <Settings className="h-4 w-4" />
                                    <AlertTitle>Falta el RUC de su Empresa</AlertTitle>
                                    <AlertDescription>
                                        Para poder determinar su fecha de vencimiento, por favor ingrese el RUC en la sección de <Link href="/app/empresas/configuracion-sunat" className="font-bold underline hover:text-destructive">Configuración de SUNAT</Link> y vuelva a generar el reporte.
                                    </AlertDescription>
                                </Alert>
                            )}
                            {reportData.dueDate && !reportData.rucMissing && (
                                <Alert variant="default" className="mb-4 bg-slate-900 text-white border-slate-700 shadow-lg">
                                    <CalendarDays className="h-5 w-5 text-white" />
                                    <AlertTitle className="text-xl font-bold text-white">Fecha de Vencimiento de Declaración</AlertTitle>
                                    <AlertDescription className="text-lg text-slate-200">
                                        Para el período de <strong>{months.find(m => m.value.toString() === selectedMonth)?.label} {selectedYear}</strong>, su fecha límite de pago es el <strong>{format(new Date(reportData.dueDate + 'T00:00:00'), "dd 'de' MMMM 'de' yyyy", { locale: es })}</strong>.
                                    </AlertDescription>
                                </Alert>
                            )}
                             {!reportData.dueDate && !reportData.rucMissing && reportData.hasVencimientosData && (
                                 <Alert variant="default" className="mb-4 bg-amber-50 border-amber-200 dark:bg-amber-900/30 dark:border-amber-700">
                                    <CalendarDays className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                                    <AlertTitle className="text-amber-900 dark:text-amber-200">Fecha de Vencimiento no Encontrada</AlertTitle>
                                    <AlertDescription className="text-amber-800 dark:text-amber-300">
                                       No se encontró una fecha en el cronograma para el período y RUC seleccionados.
                                    </AlertDescription>
                                </Alert>
                            )}
                            {!reportData.hasVencimientosData && !reportData.rucMissing && (
                                <Alert variant="default" className="mb-4 bg-amber-50 border-amber-200 dark:bg-amber-900/30 dark:border-amber-700">
                                    <CalendarDays className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                                    <AlertTitle className="text-amber-900 dark:text-amber-200">Cronograma de Vencimientos Vacío</AlertTitle>
                                    <AlertDescription className="text-amber-800 dark:text-amber-300">
                                        No hay datos en la tabla de vencimientos. Por favor, importe el PDF del cronograma de SUNAT para ver las fechas límite.
                                    </AlertDescription>
                                </Alert>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <SummaryBox title="Total Ventas (Débito Fiscal)" base={reportData.summary.sales.base} igv={reportData.summary.sales.igv} total={reportData.summary.sales.total} icon={FileText} color="blue" />
                                <div className="flex items-center justify-center text-4xl text-muted-foreground font-light">-</div>
                                <SummaryBox title="Total Compras (Crédito Fiscal)" base={reportData.summary.purchases.base} igv={reportData.summary.purchases.igv} total={reportData.summary.purchases.total} icon={ShoppingBag} color="green" />
                            </div>
                            <div className="mt-6 border-t pt-6 flex flex-col items-center justify-center gap-4 text-center">
                                <ArrowRight className="h-8 w-8 text-muted-foreground hidden md:block rotate-90 md:rotate-0"/>
                                <Card className="p-6 bg-primary/10 border-primary w-full max-w-md">
                                    <h3 className="text-lg font-semibold text-primary">IGV a Pagar a SUNAT</h3>
                                    <p className="text-4xl font-bold text-primary mt-2">{formatCurrency(reportData.summary.igvToPay)}</p>
                                </Card>
                            </div>
                        </CardContent>
                    </Card>

                    <ReportDetailTable title="Detalle de Ventas" data={reportData.details.sales} clientOrProvider="Cliente" />
                    <ReportDetailTable title="Detalle de Compras" data={reportData.details.purchases} clientOrProvider="Proveedor" />
                </div>
            )}
        </div>
    );
}

function SummaryBox({ title, base, igv, total, icon: Icon, color }: { title: string, base: number, igv: number, total: number, icon: React.ElementType, color: 'blue' | 'green' }) {
    const formatCurrency = (amount: number) => `S/ ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const colorClasses = {
        blue: { text: 'text-blue-600 dark:text-blue-400', border: 'border-blue-200 dark:border-blue-800/50', bg: 'bg-blue-50 dark:bg-blue-950' },
        green: { text: 'text-green-600 dark:text-green-400', border: 'border-green-200 dark:border-green-800/50', bg: 'bg-green-50 dark:bg-green-950' },
    }
    
    return (
        <div className={cn("p-4 rounded-lg border", colorClasses[color].border, colorClasses[color].bg)}>
            <div className="flex items-center gap-3 mb-3">
                <Icon className={cn("h-6 w-6", colorClasses[color].text)} />
                <h3 className="font-semibold text-lg text-foreground">{title}</h3>
            </div>
            <div className="space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground">
                    <span>Base Imponible:</span>
                    <span className="text-foreground font-medium">{formatCurrency(base)}</span>
                </div>
                <div className="flex justify-between font-bold">
                    <span>IGV (18%):</span>
                    <span className={colorClasses[color].text}>{formatCurrency(igv)}</span>
                </div>
                <div className="flex justify-between border-t border-border mt-1 pt-1 font-semibold">
                    <span>Total:</span>
                    <span className="text-foreground">{formatCurrency(total)}</span>
                </div>
            </div>
        </div>
    )
}

function ReportDetailTable({ title, data, clientOrProvider }: { title: string, data: any[], clientOrProvider: 'Cliente' | 'Proveedor' }) {
     const formatCurrency = (amount: number) => `S/ ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
     const formatDate = (dateString: string) => format(new Date(dateString), 'dd/MM/yyyy');
     const totalBase = data.reduce((sum, item) => sum + item.base, 0);
     const totalIgv = data.reduce((sum, item) => sum + item.igv, 0);
     const totalTotal = data.reduce((sum, item) => sum + item.total, 0);
    
    return (
        <Card>
            <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Fecha</TableHead>
                            <TableHead>Tipo</TableHead>
                            <TableHead>Documento</TableHead>
                            <TableHead>{clientOrProvider}</TableHead>
                            <TableHead className="text-right">Base Imp.</TableHead>
                            <TableHead className="text-right">IGV</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length === 0 ? (
                            <TableRow><TableCell colSpan={7} className="h-24 text-center">No hay registros para este período.</TableCell></TableRow>
                        ) : data.map((item, index) => (
                             <TableRow key={index} className={cn(item.total < 0 && 'text-red-600 bg-red-50 dark:bg-red-900/20 dark:text-red-300 dark:hover:bg-red-900/30')}>
                                <TableCell>{formatDate(item.date)}</TableCell>
                                <TableCell>{item.type}</TableCell>
                                <TableCell>{item.document}</TableCell>
                                <TableCell>{item[clientOrProvider.toLowerCase() as keyof typeof item]}</TableCell>
                                <TableCell className="text-right">{formatCurrency(item.base)}</TableCell>
                                <TableCell className="text-right">{formatCurrency(item.igv)}</TableCell>
                                <TableCell className="text-right font-semibold">{formatCurrency(item.total)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                     {data.length > 0 && (
                        <TableFooter>
                            <TableRow>
                                <TableCell colSpan={4} className="text-right font-bold">TOTALES</TableCell>
                                <TableCell className="text-right font-bold">{formatCurrency(totalBase)}</TableCell>
                                <TableCell className="text-right font-bold">{formatCurrency(totalIgv)}</TableCell>
                                <TableCell className="text-right font-bold">{formatCurrency(totalTotal)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </CardContent>
        </Card>
    )
}

    
