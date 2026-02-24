
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, Globe, AlertTriangle, CheckCircle, Table as TableIcon } from 'lucide-react';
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
                <p className="text-muted-foreground">Área para probar nuevas funciones dinámicas.</p>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <Card className="border-indigo-200 bg-indigo-50/30">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-indigo-700">
                            <Globe className="h-5 w-5" />
                            Scraping Dinámico: Cronograma SUNAT
                        </CardTitle>
                        <CardDescription>
                            Intenta leer directamente la tabla de obligaciones de la página oficial de SUNAT.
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
                                    <CheckCircle className="mr-1 h-3 w-3" /> Conexión Lograda
                                </Badge>
                            )}
                        </div>

                        {error && (
                            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                                <p className="font-bold flex items-center gap-2"><AlertTriangle className="h-4 w-4"/> Error de Acceso</p>
                                <p className="text-sm">{error}</p>
                            </div>
                        )}

                        {scrapedData && (
                            <div className="space-y-4">
                                <div className="border rounded-md bg-white overflow-hidden shadow-sm">
                                    <div className="p-3 border-b bg-muted/50 font-semibold flex items-center gap-2">
                                        <TableIcon className="h-4 w-4 text-indigo-600" />
                                        Datos extraídos de la tabla HTML:
                                    </div>
                                    <div className="max-h-96 overflow-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead className="w-16">Fila</TableHead>
                                                    <TableHead>Contenido Detectado</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {scrapedData.map((row, i) => (
                                                    <TableRow key={i}>
                                                        <TableCell className="font-mono text-xs text-muted-foreground">{row.fila}</TableCell>
                                                        <TableCell className="flex flex-wrap gap-1">
                                                            {row.datos.map((celda: string, j: number) => (
                                                                <Badge key={j} variant="secondary" className="font-normal text-[10px] bg-slate-100">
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
                                <Alert className="bg-amber-50 border-amber-200">
                                    <AlertDescription className="text-amber-800 text-xs">
                                        Si la tabla anterior muestra los meses y fechas, significa que el sistema puede automatizar la carga de impuestos sin que tú subas archivos.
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
