
'use client';

import { useState } from 'react';
import * as XLSX from 'xlsx';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FileUp, ListChecks, Loader2, AlertTriangle, Download, Upload, CheckCircle, RefreshCw } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { bulkUpsertProducts } from '../actions';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import Link from 'next/link';
import { format } from 'date-fns';

type DetalleRow = {
  factura_serie_correlativo: string;
  codigo?: string;
  descripcion: string;
  stock: number;
  costo_unitario_sin_igv?: number;
  precio_venta: number;
  tipo_afectacion_igv?: string;
  categoria?: string;
  tienda_id: number;
  unidades_2?: number;
  precio_2?: number;
  url_imagen?: string;
  unidad_medida?: string;
};

type CompraRow = {
    factura_serie_correlativo: string;
    proveedor_ruc: string;
    proveedor_razon_social: string;
    fecha_factura: string | number;
    subtotal: number;
    igv: number;
    total: number;
    tienda_id: number;
}

const normalizeHeader = (header: string) => {
  return header
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, '');
};

const headerMappingDetalle: { [key: string]: keyof DetalleRow } = {
  'facturaseriecorrelativo': 'factura_serie_correlativo',
  'codigoproducto': 'codigo',
  'codigo': 'codigo',
  'descripcion': 'descripcion',
  'stock': 'stock',
  'cantidad': 'stock',
  'costounitariosinigv': 'costo_unitario_sin_igv',
  'precioventa': 'precio_venta',
  'precio': 'precio_venta',
  'afectacionigv': 'tipo_afectacion_igv',
  'categoria': 'categoria',
  'tiendaid': 'tienda_id',
  'unidades2': 'unidades_2',
  'precio2': 'precio_2',
  'urlimagen': 'url_imagen',
  'unidadmedida': 'unidad_medida',
};

const headerMappingCompras: { [key: string]: keyof CompraRow } = {
  'facturaseriecorrelativo': 'factura_serie_correlativo',
  'proveedorruc': 'proveedor_ruc',
  'proveedorrazonsocial': 'proveedor_razon_social',
  'fechafactura': 'fecha_factura',
  'subtotal': 'subtotal',
  'igv': 'igv',
  'total': 'total',
  'tiendaid': 'tienda_id',
};


export default function BulkLoadPage() {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [jsonData, setJsonData] = useState<{ compras: CompraRow[], detalle: DetalleRow[] }>({ compras: [], detalle: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [uploadResults, setUploadResults] = useState<any[]>([]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
      setJsonData({ compras: [], detalle: [] });
      setUploadResults([]);
    }
  };

  const handleProcessFile = () => {
    if (!file) {
      toast({ variant: 'destructive', title: 'Error', description: 'Por favor, seleccione un archivo Excel.' });
      return;
    }
    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        const comprasSheet = workbook.Sheets['Compras'];
        const detalleSheet = workbook.Sheets['Detalle'];

        if (!comprasSheet || !detalleSheet) {
            throw new Error("El archivo Excel debe contener las hojas 'Compras' y 'Detalle'.");
        }

        const rawJsonCompras = XLSX.utils.sheet_to_json<any>(comprasSheet, { raw: false, cellDates: true });
        const rawJsonDetalle = XLSX.utils.sheet_to_json<any>(detalleSheet);

        const formattedCompras = rawJsonCompras.map(row => {
            const newRow: Partial<CompraRow> = {};
            for (const rawHeader in row) {
                const normalized = normalizeHeader(rawHeader);
                const mappedKey = headerMappingCompras[normalized];
                if (mappedKey) {
                    (newRow as any)[mappedKey] = row[rawHeader];
                }
            }
            return newRow as CompraRow;
        });

        const formattedDetalle = rawJsonDetalle.map(row => {
            const newRow: Partial<DetalleRow> = {};
            for (const rawHeader in row) {
                const normalized = normalizeHeader(rawHeader);
                const mappedKey = headerMappingDetalle[normalized];
                if (mappedKey) {
                    (newRow as any)[mappedKey] = row[rawHeader];
                }
            }
            return newRow as DetalleRow;
        });
        
        const firstInvalidCompra = formattedCompras.find(row => !row.factura_serie_correlativo || !row.proveedor_ruc || !row.tienda_id);
        if (firstInvalidCompra) {
            throw new Error('Todas las filas de la hoja `Compras` deben tener como mínimo: `factura_serie_correlativo`, `proveedor_ruc` y `tienda_id`.');
        }
        
        const firstInvalidDetalle = formattedDetalle.find(row => !row.factura_serie_correlativo || !row.descripcion || !row.tienda_id);
        if (firstInvalidDetalle) {
            throw new Error('Todas las filas de la hoja `Detalle` deben tener como mínimo: `factura_serie_correlativo`, `descripcion` y `tienda_id`.');
        }
        
        setJsonData({ compras: formattedCompras, detalle: formattedDetalle });
        toast({ title: 'Éxito', description: `${formattedCompras.length} compras y ${formattedDetalle.length} productos de detalle han sido leídos.` });
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error de Lectura', description: error.message || 'El archivo no tiene el formato correcto o está dañado.' });
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleUpload = async () => {
    if (jsonData.compras.length === 0 || jsonData.detalle.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'No hay datos para cargar. Procese un archivo primero.' });
      return;
    }
    setIsUploading(true);
    setUploadResults([]);
    
    const result = await bulkUpsertProducts(jsonData.compras, jsonData.detalle);

    if (result.error) {
      toast({ variant: 'destructive', title: 'Error en Carga Masiva', description: result.error });
      setUploadResults([{ identifier: 'GENERAL', status: 'ERROR', message: result.error }]);
    } else {
      toast({ title: 'Carga Completada', description: 'El proceso de carga masiva ha finalizado. Revise los resultados.' });
      setUploadResults(result.data || []);
    }
    
    setIsUploading(false);
  };
  
  const handleDownloadTemplate = async () => {
      setIsDownloading(true);
      try {
        const comprasData = [
            {
                factura_serie_correlativo: "F001-12345",
                proveedor_ruc: "20111222333",
                proveedor_razon_social: "PROVEEDOR EJEMPLO SAC",
                fecha_factura: format(new Date(), 'dd/MM/yyyy'),
                subtotal: 900.00,
                igv: 162.00,
                total: 1062.00,
                tienda_id: 1,
            }
        ];
        
        const detalleData = [
            {
                factura_serie_correlativo: "F001-12345",
                codigo: "P001",
                descripcion: "Producto de Ejemplo 1",
                stock: 10,
                costo_unitario_sin_igv: 80.00,
                precio_venta: 120.50,
                afectacion_igv: "Gravado - Operación Onerosa",
                categoria: "Ejemplo",
                tienda_id: 1,
                unidades_2: 6,
                precio_2: 700.00,
                url_imagen: "",
                unidad_medida: "NIU"
            },
            {
                factura_serie_correlativo: "F001-12345",
                codigo: "P002",
                descripcion: "Producto de Ejemplo 2 (misma factura)",
                stock: 5,
                costo_unitario_sin_igv: 20.00,
                precio_venta: 35.00,
                afectacion_igv: "Gravado - Operación Onerosa",
                categoria: "Ejemplo",
                tienda_id: 1,
                unidades_2: null,
                precio_2: null,
                url_imagen: "",
                unidad_medida: "KGM"
            }
        ];
        
        const wsCompras = XLSX.utils.json_to_sheet(comprasData);
        const wsDetalle = XLSX.utils.json_to_sheet(detalleData);
        
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, wsCompras, "Compras");
        XLSX.utils.book_append_sheet(workbook, wsDetalle, "Detalle");
        
        XLSX.writeFile(workbook, "plantilla_carga_compras.xlsx");

      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error al Descargar', description: `No se pudo generar la plantilla: ${e.message}`});
      } finally {
        setIsDownloading(false);
      }
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <header>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/app/dashboard">Dashboard</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
               <BreadcrumbLink asChild>
                <Link href="/app/products">Catálogo de Productos</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Carga Masiva de Compras</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Carga Masiva de Compras</h1>
        <p className="text-muted-foreground">Registre sus facturas de compra y los productos detallados en ellas usando una plantilla de Excel.</p>
      </header>
      
      <Alert>
        <ListChecks className="h-4 w-4" />
        <AlertTitle>Instrucciones</AlertTitle>
        <AlertDescription>
            <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Descargue la plantilla. El archivo Excel contendrá dos hojas: <strong>"Compras"</strong> y <strong>"Detalle"</strong>.</li>
                <li>En la hoja "Compras", registre una fila por cada factura de proveedor con sus totales.</li>
                <li>En la hoja "Detalle", registre una fila por cada producto de esas facturas, incluyendo el ID de la tienda a la que pertenece.</li>
                <li>Si un `codigo` de producto ya existe en la tienda indicada, se actualizará su precio y costo. Si está en blanco o no existe, se creará un producto nuevo.</li>
                <li>La columna `stock` en la hoja "Detalle" representa la cantidad que está ingresando en esta compra.</li>
            </ol>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Paso 1: Seleccionar y Procesar Archivo</CardTitle>
          <CardDescription>Elija el archivo .xlsx o .xls con las hojas "Compras" y "Detalle".</CardDescription>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-2">
                <Label>Archivo Excel</Label>
                <div className="flex items-center gap-2">
                    <Label htmlFor="excel-file" className="flex items-center gap-2 h-10 px-4 py-2 bg-secondary text-secondary-foreground rounded-md cursor-pointer hover:bg-secondary/80">
                        <Upload className="h-4 w-4"/>
                        <span>Seleccionar archivo</span>
                    </Label>
                    <Input id="excel-file" type="file" accept=".xlsx, .xls" onChange={handleFileChange} className="hidden"/>
                    {file && <span className="text-sm text-muted-foreground truncate">{file.name}</span>}
                </div>
            </div>
             <Button onClick={handleProcessFile} disabled={!file || isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileUp className="mr-2 h-4 w-4" />}
                Procesar Archivo
            </Button>
            <Button variant="outline" onClick={handleDownloadTemplate} disabled={isDownloading}>
                {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4" />}
                Descargar Plantilla
            </Button>
        </CardContent>
      </Card>
      
      {jsonData.detalle.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Paso 2: Revisar Productos en Detalle y Cargar</CardTitle>
            <CardDescription>Verifique los productos leídos de la hoja "Detalle". Si todo es correcto, proceda con la carga de todos los datos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-96 overflow-auto border rounded-md">
              <Table>
                <TableHeader className="sticky top-0 bg-muted">
                  <TableRow>
                    <TableHead>Factura Compra</TableHead>
                    <TableHead>Tienda ID</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead>Stock a Añadir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jsonData.detalle.map((row, index) => (
                    <TableRow key={index}>
                      <TableCell>{row.factura_serie_correlativo}</TableCell>
                      <TableCell>{row.tienda_id}</TableCell>
                      <TableCell>{row.codigo || '(Automático)'}</TableCell>
                      <TableCell>{row.descripcion}</TableCell>
                      <TableCell>{row.stock || 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
             <Button onClick={handleUpload} disabled={isUploading} className="w-full sm:w-auto">
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4" />}
                Cargar {jsonData.compras.length} Compras y {jsonData.detalle.length} Detalles
            </Button>
          </CardContent>
        </Card>
      )}

      {uploadResults.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Resultados de la Carga</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Identificador</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Mensaje</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {uploadResults.map((res, i) => (
                    <TableRow key={i}>
                      <TableCell>{res.identifier}</TableCell>
                      <TableCell>
                        {res.status === 'SUCCESS' && <Badge variant="outline" className="text-green-600 border-green-200"><CheckCircle className="mr-2 h-3 w-3"/>Éxito</Badge>}
                        {res.status === 'ERROR' && <Badge variant="destructive"><AlertTriangle className="mr-2 h-3 w-3"/>Error</Badge>}
                      </TableCell>
                      <TableCell>{res.message}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
      )}
    </div>
  );
}
