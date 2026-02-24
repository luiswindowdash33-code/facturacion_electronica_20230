
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, Database, AlertTriangle, CheckCircle, Table as TableIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { scrapeSunatSchedule } from './actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function PruebasPage() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [scrapedData, setScrapedData] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleTestScraping = async () => {
        setIsLoading(true);
        setError(null);
        setScrapedData(null);

        try {
            const currentYear = new Date().getFullYear();
            const result = await scrapeSunatSchedule(currentYear);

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
                <p className="text-muted-foreground">Área para probar nuevas funciones antes de pasarlas a producción.</p>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-indigo-200 bg-indigo-50/30">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Globe className="h-5 w-5 text-indigo-600" />
                            Prueba de Scraping: Cronograma SUNAT
                        </CardTitle>
                        <CardDescription>
                            Esta prueba intenta conectarse directamente a la web de SUNAT y leer la tabla de vencimientos sin necesidad de PDF.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                            <Button onClick={handleTestScraping} disabled={isLoading} className="bg-indigo-600 hover:bg-indigo-700">
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Globe className="mr-2 h-4 w-4" />}
                                Leer Web SUNAT ({new Date().getFullYear()})
                            </Button>
                            {scrapedData && (
                                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                    <CheckCircle className="mr-1 h-3 w-3" /> Conexión Exitosa
                                </Badge>
                            )}
                        </div>

                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-start gap-3">
                                <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                                <div>
                                    <p className="font-bold">No se pudo leer la tabla</p>
                                    <p className="text-sm">{error}</p>
                                    <p className="text-xs mt-2 opacity-80 italic">Nota: Las webs gubernamentales a veces bloquean accesos automáticos. Esta prueba nos dirá si es viable.</p>
                                </div>
                            </div>
                        )}

                        {scrapedData && (
                            <div className="space-y-4">
                                <div className="border rounded-md bg-white">
                                    <div className="p-3 border-b bg-muted/50 font-semibold flex items-center gap-2">
                                        <TableIcon className="h-4 w-4" />
                                        Datos crudos detectados en la tabla:
                                    </div>
                                    <div className="max-h-96 overflow-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead className="w-16">Fila</TableHead>
                                                    <TableHead>Contenido de Celdas (Texto extraído)</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {scrapedData.map((row, i) => (
                                                    <TableRow key={i}>
                                                        <TableCell className="font-mono text-xs">{row.fila}</TableCell>
                                                        <TableCell className="flex flex-wrap gap-1">
                                                            {row.datos.map((celda: string, j: number) => (
                                                                <Badge key={j} variant="secondary" className="font-normal text-[10px]">
                                                                    {celda}
                                                                </Badge>
                                                            ))}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm">
                                    <p className="font-bold">¿Qué sigue?</p>
                                    <p>Si ves los meses y las fechas arriba, el scraping funciona. El siguiente paso sería procesar ese texto para convertirlo en fechas reales (ej: "16 Feb" -> "2025-02-16") y guardarlas en Supabase automáticamente.</p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
