
'use client';

import { useState, useRef, useEffect } from 'react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Upload, Loader2, FileCheck, AlertTriangle, FileX, CheckCircle, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { downloadExcelTemplate, bulkCreateOrUpdateProducts } from '../actions';
import * as xlsx from 'xlsx';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

type ProcessingResult = {
    createdCount: number;
    updatedCount: number;
    totalCount: number;
    errors: string[];
}

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function BulkLoadPage() {
    const { toast } = useToast();
    const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [fileName, setFileName] = useState<string | null>(null);
    const [result, setResult] = useState<ProcessingResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);

    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            setCurrentUser(JSON.parse(storedUser));
        }
    }, []);

    const handleDownloadTemplate = async () => {
        setIsLoadingTemplate(true);
        try {
            const base64 = await downloadExcelTemplate();
            const byteCharacters = atob(base64);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'plantilla_carga_masiva.xlsx';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            toast({ title: 'Plantilla descargada', description: 'El archivo de plantilla ha sido descargado.' });
        } catch (error: any) {
            console.error(error);
            toast({ variant: 'destructive', title: 'Error', description: 'No se pudo descargar la plantilla.' });
        } finally {
            setIsLoadingTemplate(false);
        }
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!currentUser?.tienda_id) {
            toast({ variant: 'destructive', title: 'Tienda no asignada', description: 'No tienes una tienda asignada para realizar la carga masiva. Los administradores deben seleccionar una tienda en la carga masiva (próximamente).' });
            return;
        }

        setFileName(file.name);
        setIsUploading(true);
        setResult(null);

        try {
            const data = await file.arrayBuffer();
            const workbook = xlsx.read(data);
            const worksheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[worksheetName];
            const json = xlsx.utils.sheet_to_json(worksheet);
            
            const productsToUpload = json.map((row: any, index: number) => {
                const requiredFields = ['código', 'descripción', 'costo_unitario', 'cantidad', 'precio', 'afectacion_igv'];
                for(const field of requiredFields) {
                    if (row[field] === undefined || row[field] === null || String(row[field]).trim() === '') {
                         throw new Error(`Fila ${index + 2}: El campo requerido '${field}' está vacío.`);
                    }
                }
                
                return {
                    código: String(row['código']),
                    descripción: String(row['descripción']),
                    costo_unitario: Number(row['costo_unitario']),
                    cantidad: Number(row['cantidad']),
                    precio: Number(row['precio']),
                    afectacion_igv: String(row['afectacion_igv']),
                    categoria: row['categoria'] ? String(row['categoria']) : null,
                    precio_caja: row['precio_caja'] ? Number(row['precio_caja']) : null,
                    unidades_caja: row['unidades_caja'] ? Number(row['unidades_caja']) : null,
                    tienda_id: currentUser.tienda_id,
                };
            });

            if (productsToUpload.length === 0) {
                toast({ variant: 'destructive', title: 'Archivo vacío', description: 'El archivo de Excel no contiene datos para procesar.' });
                resetState();
                return;
            }

            const uploadResult = await bulkCreateOrUpdateProducts(productsToUpload);
            setResult(uploadResult);
            toast({ title: 'Proceso completado', description: 'La carga masiva ha finalizado.' });

        } catch (error: any) {
            console.error("Upload Error:", error);
            setResult({ createdCount: 0, updatedCount: 0, totalCount: 0, errors: [error.message] });
            toast({ variant: 'destructive', title: 'Error de Carga', description: `Ocurrió un error: ${error.message}` });
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };
    
    const resetState = () => {
        setResult(null);
        setFileName(null);
        setIsUploading(false);
    }

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbLink href="/products">Productos</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Carga Masiva</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Carga Masiva de Productos</h1>
                <p className="text-muted-foreground">Importe productos y registre compras masivas desde un archivo de Excel.</p>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle>Paso 1: Descargar Plantilla</CardTitle>
                    <CardDescription>
                        Descargue la plantilla de Excel para asegurarse de que su archivo tenga el formato correcto.
                        Complete el archivo con la información de su compra.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Button onClick={handleDownloadTemplate} disabled={isLoadingTemplate}>
                        {isLoadingTemplate ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="mr-2 h-4 w-4" />
                        )}
                        Descargar Plantilla
                    </Button>
                </CardContent>
            </Card>

             <Card>
                <CardHeader>
                    <CardTitle>Paso 2: Subir Archivo</CardTitle>
                    <CardDescription>
                        Seleccione el archivo de Excel que completó. El sistema creará los productos nuevos y
                        actualizará el stock y costo de los productos existentes en su tienda asignada.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="flex flex-col sm:flex-row items-center gap-4">
                        <Button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading || !currentUser?.tienda_id}
                        >
                            {isUploading ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                                <Upload className="mr-2 h-4 w-4" />
                            )}
                            Seleccionar Archivo
                        </Button>
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            className="hidden"
                            accept=".xlsx, .xls"
                        />
                        {fileName && (
                             <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <FileCheck className="h-4 w-4 text-green-500" />
                                <span>{fileName}</span>
                             </div>
                        )}
                        {!currentUser?.tienda_id && (
                            <Alert variant="destructive" className="w-full sm:w-auto">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>No tiene tienda asignada</AlertTitle>
                                <AlertDescription>
                                No puede subir archivos porque su usuario no está asignado a una tienda.
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>
                </CardContent>
            </Card>

            {isUploading && (
                 <Card className="bg-blue-50 border-blue-200">
                    <CardHeader className="flex flex-row items-center gap-4">
                       <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                       <div>
                         <CardTitle className="text-blue-800">Procesando Archivo...</CardTitle>
                         <CardDescription className="text-blue-700">
                            Esto puede tardar unos momentos. Por favor, no cierre ni actualice esta página.
                         </CardDescription>
                       </div>
                    </CardHeader>
                 </Card>
            )}

            {result && !isUploading && (
                <Card>
                    <CardHeader>
                        <CardTitle>Resultados de la Carga</CardTitle>
                         <CardDescription>
                            El proceso ha finalizado. Aquí está el resumen.
                         </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {result.errors.length === 0 ? (
                             <Alert variant="default" className="bg-green-50 border-green-200">
                                <CheckCircle className="h-4 w-4 text-green-600" />
                                <AlertTitle className="text-green-800">Carga Exitosa</AlertTitle>
                                <AlertDescription className="text-green-700">
                                    Se procesaron todos los productos del archivo sin errores.
                                </AlertDescription>
                            </Alert>
                        ) : (
                             <Alert variant="destructive">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>Proceso con Errores</AlertTitle>
                                <AlertDescription>
                                   Algunos productos no se pudieron procesar. Revise la lista de errores.
                                </AlertDescription>
                            </Alert>
                        )}
                        
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                            <div className="p-4 bg-muted rounded-lg">
                                <p className="text-sm text-muted-foreground">Productos Procesados</p>
                                <p className="text-2xl font-bold">{result.totalCount}</p>
                            </div>
                             <div className="p-4 bg-green-50 rounded-lg">
                                <p className="text-sm text-green-700">Nuevos Creados</p>
                                <p className="text-2xl font-bold text-green-800">{result.createdCount}</p>
                            </div>
                            <div className="p-4 bg-blue-50 rounded-lg">
                                <p className="text-sm text-blue-700">Stock Actualizado</p>
                                <p className="text-2xl font-bold text-blue-800">{result.updatedCount}</p>
                            </div>
                        </div>

                        {result.errors.length > 0 && (
                            <div className="space-y-2 pt-4">
                                <h3 className="font-semibold flex items-center gap-2"><FileX className="h-5 w-5 text-destructive"/> Errores Encontrados ({result.errors.length})</h3>
                                <div className="max-h-40 overflow-y-auto bg-muted rounded-lg p-3 text-sm font-mono text-destructive">
                                    <ul className="space-y-1">
                                    {result.errors.map((error, index) => (
                                        <li key={index}>- {error}</li>
                                    ))}
                                    </ul>
                                </div>
                            </div>
                        )}
                        <Button onClick={resetState} variant="outline" className="mt-4">
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Cargar Otro Archivo
                        </Button>
                    </CardContent>
                </Card>
            )}

        </div>
    );
}
