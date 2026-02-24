'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, AlertTriangle, DatabaseZap, RefreshCw, Table as TableIcon, CheckCircle2, Info } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { scrapeSunatSchedule, syncSunatSchedule } from './actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from "@/components/ui/label";
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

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
                toast({ title: 'Datos Limpios', description: `Se detectaron ${result.data?.length} periodos tributarios correctamente.` });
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

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Administración</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Sincronización SUNAT</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4 text-primary">Laboratorio de Datos SUNAT</h1>
                <p className="text-muted-foreground">Automatiza la lectura del cronograma mensual sin necesidad de subir archivos PDF.</p>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-primary/20 shadow-sm">
                    <CardHeader className="bg-primary/5">
                        <CardTitle className="flex items-center gap-2 text-primary">
                            <Globe className="h-5 w-5" />
                            Extracción Directa desde sunat.gob.pe
                        </CardTitle>
                        <CardDescription>
                            El robot buscará la tabla oficial del año {testYear} y formateará las fechas para tu sistema.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase text-muted-foreground">Año de Cronograma</Label>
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
                            
                            <Button onClick={handleTestScraping} disabled={isLoading || isSyncing} size="lg">
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                                1. Pre-visualizar Datos Web
                            </Button>

                            {scrapedData && (
                                <Button onClick={handleSync} disabled={isSyncing} variant="default" className="bg-green-600 hover:bg-green-700 shadow-lg text-white" size="lg">
                                    {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                                    2. Guardar en Supabase
                                </Button>
                            )}
                        </div>

                        {error && (
                            <Alert variant="destructive">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>Error de Conexión</AlertTitle>
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}

                        {scrapedData && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="border rounded-xl bg-white overflow-hidden shadow-sm">
                                    <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
                                        <div className="flex items-center gap-2 font-bold text-slate-700">
                                            <TableIcon className="h-5 w-5 text-primary" />
                                            Vista Previa: Formato de Tabla sunat_vencimientos
                                        </div>
                                        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                                            {scrapedData.length} Meses Detectados
                                        </Badge>
                                    </div>
                                    <div className="max-h-[500px] overflow-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-slate-100/50">
                                                    <TableHead className="font-bold">Periodo Tributario</TableHead>
                                                    <TableHead className="font-bold">Dígito RUC</TableHead>
                                                    <TableHead className="font-bold text-right">Fecha Formato DB (ISO)</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {scrapedData.map((monthData, i) => (
                                                    <React.Fragment key={i}>
                                                        {monthData.vencimientos.map((v: any, j: number) => (
                                                            <TableRow key={`${i}-${j}`} className={cn(j === 0 && "border-t-2 border-slate-200", "hover:bg-slate-50")}>
                                                                <TableCell className="font-bold text-primary">
                                                                    {j === 0 ? monthData.periodo_tributario : ""}
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Badge variant="secondary" className="font-mono text-xs">
                                                                        Dígito: {v.ultimo_digito_ruc}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right font-mono font-semibold text-slate-600">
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
                                <Alert className="bg-blue-50 border-blue-200">
                                    <CheckCircle2 className="h-4 w-4 text-blue-600" />
                                    <AlertTitle className="text-blue-800 font-bold">Verificación de Calidad</AlertTitle>
                                    <AlertDescription className="text-blue-700">
                                        Los datos han sido limpiados y convertidos. Si las fechas en la columna derecha coinciden con el cronograma oficial, presiona el botón <strong>"Guardar en Supabase"</strong> para terminar.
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