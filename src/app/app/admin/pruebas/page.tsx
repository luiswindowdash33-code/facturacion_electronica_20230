
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, AlertTriangle, CheckCircle, Table as TableIcon, CalendarDays, Info, DatabaseZap, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { scrapeSunatSchedule, syncSunatSchedule } from './actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export default function PruebasPage() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [scrapedData, setScrapedData] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [testYear, setTestYear] = useState<string>("2026");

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
                toast({ title: 'Datos Estructurados', description: `Se han detectado ${result.data?.length} meses del cronograma.` });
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
                toast({ title: '¡Sincronización Exitosa!', description: `Se han guardado ${result.count} fechas de vencimiento en Supabase.` });
                setScrapedData(null); // Limpiar para indicar fin
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Admin</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Laboratorio de Pruebas</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4 text-indigo-600">Sincronización Dinámica SUNAT</h1>
                <p className="text-muted-foreground">Extrae el cronograma oficial directamente de la web de SUNAT y actualiza tu base de datos.</p>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-indigo-200 bg-indigo-50/30 shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-indigo-700">
                            <Globe className="h-5 w-5" />
                            Robot de Extracción: Cronograma {testYear}
                        </CardTitle>
                        <CardDescription>
                            Este proceso lee la web oficial de SUNAT, limpia los datos y los prepara para tu sistema de reportes.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                                    <CalendarDays className="h-4 w-4" /> Año a Sincronizar
                                </label>
                                <Select value={testYear} onValueChange={setTestYear}>
                                    <SelectTrigger className="w-32 bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="2025">2025</SelectItem>
                                        <SelectItem value="2026">2026</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <Button onClick={handleTestScraping} disabled={isLoading || isSyncing} className="bg-indigo-600 hover:bg-indigo-700">
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                                1. Pre-visualizar Cronograma
                            </Button>

                            {scrapedData && (
                                <Button onClick={handleSync} disabled={isSyncing} className="bg-green-600 hover:bg-green-700 shadow-lg shadow-green-100">
                                    {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                                    2. Guardar en Supabase
                                </Button>
                            )}
                        </div>

                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                                <p className="font-bold flex items-center gap-2 mb-1"><AlertTriangle className="h-4 w-4"/> Error de Acceso</p>
                                <p className="text-sm">{error}</p>
                            </div>
                        )}

                        {scrapedData && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-500">
                                <div className="border rounded-xl bg-white overflow-hidden shadow-md">
                                    <div className="p-4 border-b bg-slate-50 font-bold flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-indigo-600">
                                            <TableIcon className="h-5 w-5" />
                                            Vista Previa: Datos Listos para tu Tabla
                                        </div>
                                        <Badge variant="secondary" className="bg-indigo-100 text-indigo-700 border-indigo-200">
                                            {scrapedData.length} Meses Detectados
                                        </Badge>
                                    </div>
                                    <div className="max-h-[500px] overflow-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-slate-100">
                                                    <TableHead className="font-bold text-slate-900">Periodo</TableHead>
                                                    <TableHead className="font-bold text-slate-900">Dígito RUC</TableHead>
                                                    <TableHead className="font-bold text-slate-900 text-right">Fecha Vencimiento (Formato DB)</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {scrapedData.map((monthData, i) => (
                                                    <React.Fragment key={i}>
                                                        {monthData.vencimientos.map((v: any, j: number) => (
                                                            <TableRow key={`${i}-${j}`} className={cn(j === 0 && "border-t-2 border-slate-200", "hover:bg-slate-50")}>
                                                                <TableCell className="font-bold text-indigo-600">
                                                                    {j === 0 ? monthData.periodo_tributario : ""}
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Badge variant="outline" className="bg-slate-50">Dígitos: {v.ultimo_digito_ruc}</Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right font-mono font-semibold text-slate-700">
                                                                    {v.fecha_vencimiento}
                                                                </TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </React.Fragment>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                                <Alert className="bg-amber-50 border-amber-200">
                                    <Info className="h-4 w-4 text-amber-600" />
                                    <AlertTitle className="text-amber-800 font-bold">Verificación Requerida</AlertTitle>
                                    <AlertDescription className="text-amber-700">
                                        Revisa que las fechas en formato <strong>YYYY-MM-DD</strong> coincidan con los días de la web. Si todo es correcto, presiona el botón verde para actualizar tu base de datos de Supabase.
                                    </AlertDescription>
                                </Alert>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
