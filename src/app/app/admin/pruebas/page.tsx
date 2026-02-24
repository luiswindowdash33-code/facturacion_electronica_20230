'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, AlertTriangle, DatabaseZap, RefreshCw, Table as TableIcon, CheckCircle2, Fingerprint, CalendarDays, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { scrapeSunatSchedule, syncSunatSchedule, getCompanyDueDates } from './actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from "@/components/ui/label";
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const years = Array.from({ length: 5 }, (_, i) => 2026 - i);
const months = [
    { value: 1, label: 'Enero' }, { value: 2, label: 'Febrero' }, { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' }, { value: 5, label: 'Mayo' }, { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' }, { value: 8, label: 'Agosto' }, { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' }, { value: 11, label: 'Noviembre' }, { value: 12, label: 'Diciembre' }
];

export default function PruebasPage() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [scrapedData, setScrapedData] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [testYear, setTestYear] = useState<string>("2026");

    // Estados para la consulta de mis vencimientos
    const [checkYear, setCheckYear] = useState<string>("2026");
    const [checkMonth, setCheckMonth] = useState<string>(String(new Date().getMonth() + 1));
    const [isCheckingDues, setIsCheckingDues] = useState(false);
    const [myDueDates, setMyDueDates] = useState<any>(null);

    const handleTestScraping = async () => {
        setIsLoading(true);
        setError(null);
        setScrapedData(null);

        try {
            const result = await scrapeSunatSchedule(parseInt(testYear));
            if (result.error) {
                setError(result.error);
                toast({ variant: 'destructive', title: 'Error de Lectura', description: result.error });
            } else {
                setScrapedData(result.data || []);
                toast({ title: 'Éxito', description: `Se detectaron ${result.data?.length} meses del cronograma.` });
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSync = async () => {
        if (!scrapedData) return;
        setIsSyncing(true);
        try {
            const result = await syncSunatSchedule(scrapedData);
            if (result.error) {
                toast({ variant: 'destructive', title: 'Error de Sincronización', description: result.error });
            } else {
                toast({ title: '¡Base de Datos Actualizada!', description: `Se guardaron ${result.count} fechas en la tabla sunat_vencimientos.` });
                setScrapedData(null);
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };

    const handleCheckMyDues = async () => {
        setIsCheckingDues(true);
        try {
            const result = await getCompanyDueDates(parseInt(checkYear), parseInt(checkMonth));
            if (result.error) {
                toast({ variant: 'destructive', title: 'Error', description: result.error });
            } else {
                setMyDueDates(result.data);
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsCheckingDues(false);
        }
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Administración</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Laboratorio SUNAT</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4 text-primary">Laboratorio de Datos SUNAT</h1>
                <p className="text-muted-foreground">Herramientas avanzadas para la sincronización y validación del cronograma oficial.</p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* TARJETA 1: SCRAPING */}
                <Card className="border-primary/20 shadow-sm flex flex-col">
                    <CardHeader className="bg-primary/5">
                        <CardTitle className="flex items-center gap-2 text-primary">
                            <Globe className="h-5 w-5" />
                            1. Extracción Directa (Robot Web)
                        </CardTitle>
                        <CardDescription>
                            El robot visitará sunat.gob.pe y extraerá la tabla completa del año seleccionado.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6 flex-1">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase text-muted-foreground">Año a Leer</Label>
                                <Select value={testYear} onValueChange={setTestYear}>
                                    <SelectTrigger className="w-32 bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <Button onClick={handleTestScraping} disabled={isLoading || isSyncing} variant="secondary">
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                                Pre-visualizar
                            </Button>

                            {scrapedData && (
                                <Button onClick={handleSync} disabled={isSyncing} variant="default" className="bg-green-600 hover:bg-green-700 shadow-lg text-white">
                                    {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                                    Guardar en Supabase
                                </Button>
                            )}
                        </div>

                        {error && (
                            <Alert variant="destructive">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>Error en el Robot</AlertTitle>
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}

                        {scrapedData && (
                            <div className="border rounded-lg bg-white overflow-hidden max-h-[400px] overflow-y-auto shadow-inner">
                                <Table>
                                    <TableHeader className="sticky top-0 bg-slate-100 z-10">
                                        <TableRow>
                                            <TableHead className="font-bold">Periodo</TableHead>
                                            <TableHead className="font-bold">Dígito</TableHead>
                                            <TableHead className="font-bold text-right">Fecha ISO</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {scrapedData.map((monthData, i) => (
                                            <React.Fragment key={i}>
                                                {monthData.vencimientos.map((v: any, j: number) => (
                                                    <TableRow key={`${i}-${j}`} className={cn(j === 0 && "border-t-2 border-slate-200")}>
                                                        <TableCell className="font-medium text-xs">
                                                            {j === 0 ? monthData.periodo_tributario : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xs">{v.ultimo_digito_ruc}</TableCell>
                                                        <TableCell className="text-right text-xs font-mono">{v.fecha_vencimiento}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </React.Fragment>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* TARJETA 2: CONSULTA PROPIA */}
                <Card className="border-indigo-200 shadow-sm flex flex-col">
                    <CardHeader className="bg-indigo-50/50 border-b border-indigo-100">
                        <CardTitle className="flex items-center gap-2 text-indigo-700">
                            <Fingerprint className="h-5 w-5" />
                            2. Mis Vencimientos (Consulta Inteligente)
                        </CardTitle>
                        <CardDescription>
                            Verifica las fechas exactas de declaración para el RUC de tu empresa.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6 flex-1">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase text-muted-foreground">Año</Label>
                                <Select value={checkYear} onValueChange={setCheckYear}>
                                    <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase text-muted-foreground">Mes</Label>
                                <Select value={checkMonth} onValueChange={setCheckMonth}>
                                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {months.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <Button onClick={handleCheckMyDues} disabled={isCheckingDues} className="bg-indigo-600 hover:bg-indigo-700">
                                {isCheckingDues ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                Consultar
                            </Button>
                        </div>

                        {myDueDates && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-500">
                                <div className="p-4 bg-slate-900 text-white rounded-xl shadow-lg border border-slate-800">
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="text-xs font-bold uppercase tracking-widest text-slate-400">RUC Empresa: {myDueDates.ruc}</div>
                                        <Badge variant="outline" className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30">
                                            Dígito: {myDueDates.lastDigit}
                                        </Badge>
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="p-3 bg-white/5 rounded-lg border border-white/10">
                                            <p className="text-xs text-slate-400 font-bold uppercase mb-1">Vencimiento Actual</p>
                                            <p className="text-sm font-semibold mb-2">{myDueDates.current.periodo}</p>
                                            {myDueDates.current.fecha ? (
                                                <p className="text-2xl font-black text-indigo-400">{format(new Date(myDueDates.current.fecha + 'T00:00:00'), "dd MMM yyyy", {locale: es})}</p>
                                            ) : (
                                                <Badge variant="destructive" className="animate-pulse">SIN DATOS</Badge>
                                            )}
                                        </div>
                                        <div className="p-3 bg-white/5 rounded-lg border border-white/10 opacity-80">
                                            <p className="text-xs text-slate-400 font-bold uppercase mb-1">Vencimiento Anterior</p>
                                            <p className="text-sm font-semibold mb-2">{myDueDates.previous.periodo}</p>
                                            {myDueDates.previous.fecha ? (
                                                <p className="text-xl font-bold text-slate-300">{format(new Date(myDueDates.previous.fecha + 'T00:00:00'), "dd MMM yyyy", {locale: es})}</p>
                                            ) : (
                                                <Badge variant="destructive">SIN DATOS</Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {(!myDueDates.current.fecha || !myDueDates.previous.fecha) && (
                                    <Alert variant="default" className="bg-amber-50 border-amber-200">
                                        <CalendarDays className="h-4 w-4 text-amber-600" />
                                        <AlertTitle className="text-amber-800 font-bold">Datos Faltantes en Supabase</AlertTitle>
                                        <AlertDescription className="text-amber-700 text-sm">
                                            No se han cargado todos los meses en tu base de datos. Por favor, usa el <strong>Robot de Extracción</strong> a la izquierda para sincronizar el cronograma completo.
                                        </AlertDescription>
                                    </Alert>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
