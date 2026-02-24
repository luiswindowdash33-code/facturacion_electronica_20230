
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, AlertTriangle, CheckCircle, Table as TableIcon, CalendarDays, Info } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { scrapeSunatSchedule } from './actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function PruebasPage() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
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
                toast({ title: 'Éxito', description: `Se han extraído ${result.data?.length} filas de la web de SUNAT.` });
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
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
                <h1 className="text-3xl font-bold tracking-tight mt-4 text-indigo-600">Laboratorio de Pruebas</h1>
                <p className="text-muted-foreground">Área para probar la extracción dinámica del cronograma SUNAT.</p>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-indigo-200 bg-indigo-50/30 shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-indigo-700">
                            <Globe className="h-5 w-5" />
                            Scraping Dinámico: Cronograma SUNAT {testYear}
                        </CardTitle>
                        <CardDescription>
                            El sistema se conectará a la nueva URL de la SUNAT para 2026 para extraer las fechas de vencimiento automáticamente.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                                    <CalendarDays className="h-4 w-4" /> Año a Consultar
                                </label>
                                <Select value={testYear} onValueChange={setTestYear}>
                                    <SelectTrigger className="w-32 bg-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="2024">2024</SelectItem>
                                        <SelectItem value="2025">2025</SelectItem>
                                        <SelectItem value="2026">2026</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <Button onClick={handleTestScraping} disabled={isLoading} className="bg-indigo-600 hover:bg-indigo-700">
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Globe className="mr-2 h-4 w-4" />}
                                Leer Web SUNAT ({testYear})
                            </Button>
                            
                            {scrapedData && (
                                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 h-10 px-4">
                                    <CheckCircle className="mr-2 h-4 w-4" /> Conexión Exitosa
                                </Badge>
                            )}
                        </div>

                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                                <p className="font-bold flex items-center gap-2 mb-1"><AlertTriangle className="h-4 w-4"/> Error de Acceso</p>
                                <p className="text-sm">{error}</p>
                                <p className="text-xs mt-2 opacity-80 italic">Tip: Hemos actualizado la URL para el 2026. Asegúrese de tener conexión a internet estable.</p>
                            </div>
                        )}

                        {scrapedData && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-500">
                                <div className="border rounded-xl bg-white overflow-hidden shadow-md">
                                    <div className="p-4 border-b bg-slate-50 font-bold flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-indigo-600">
                                            <TableIcon className="h-5 w-5" />
                                            Datos Detectados en la Web Oficial
                                        </div>
                                        <Badge variant="secondary">{scrapedData.length} filas encontradas</Badge>
                                    </div>
                                    <div className="max-h-[500px] overflow-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-slate-100">
                                                    <TableHead className="w-16 font-bold">Fila</TableHead>
                                                    <TableHead className="font-bold">Contenido de la Fila (Celdas detectadas)</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {scrapedData.map((row, i) => (
                                                    <TableRow key={i} className="hover:bg-indigo-50/30">
                                                        <TableCell className="font-mono text-xs text-muted-foreground border-r">{row.fila}</TableCell>
                                                        <TableCell className="py-3">
                                                            <div className="flex flex-wrap gap-2">
                                                                {row.datos.map((celda: string, j: number) => (
                                                                    <div key={j} className="px-2 py-1 bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700">
                                                                        {celda}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3">
                                    <Info className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
                                    <p className="text-amber-800 text-sm">
                                        <strong>¡Éxito!</strong> El robot ha logrado leer la nueva página de la SUNAT para el 2026. Arriba puedes ver cómo ha organizado los datos de los meses y días. El siguiente paso es procesar esta información para guardarla en tu base de datos de Supabase.
                                    </p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
