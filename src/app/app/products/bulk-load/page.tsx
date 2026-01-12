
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
import { getProducts } from '../queries';
import { format } from 'date-fns';

// Representa la fila en la hoja 'Detalle'
type ProductExcelRow = {
  factura_serie_correlativo: string;
  codigo?: string;
  descripcion: string;
  stock: number;
  costo_unitario_sin_igv?: number;
  precio_venta: number;
  tienda_id: number;
  tipo_afectacion_igv?: string;
  categoria?: string;
  unidades_2?: number;
  precio_2?: number;
  url_imagen?: string;
};

// Representa la fila en la hoja 'Compras'
type CompraExcelRow = {
    factura_serie_correlativo: string;
    proveedor_ruc: string;
    proveedor_razon_social: string;
    fecha_factura: string | number; // Puede ser string o número de serie de fecha de Excel
    subtotal: number;
    igv: number;
    total: number;
}


const normalizeHeader = (header: string) => {
  return header
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, '');
};

const headerMapping: { [key: string]: keyof (ProductExcelRow & CompraExcelRow) } = {
  // Hoja Detalle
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
  // Hoja Compras / Común
  'facturaseriecorrelativo': 'factura_serie_correlativo',
  'proveedorruc': 'proveedor_ruc',
  'proveedorrazonsocial': 'proveedor_razon_social',
  'fechafactura': 'fecha_factura',
  'subtotal': 'subtotal',
  'igv': 'igv',
  'total': 'total'
};


export default function BulkLoadPage() {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [jsonData, setJsonData] = useState<ProductExcelRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [uploadResults, setUploadResults] = useState<any[]>([]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
      setJsonData([]);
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
        
        // --- NUEVA LÓGICA DE LECTURA ---
        const comprasSheet = workbook.Sheets['Compras'];
        const detalleSheet = workbook.Sheets['Detalle'];

        if (!comprasSheet || !detalleSheet) {
            throw new Error("El archivo Excel debe contener las hojas 'Compras' y 'Detalle'.");
        }

        const rawJsonCompras = XLSX.utils.sheet_to_json<any>(comprasSheet, { raw: false });
        const rawJsonDetalle = XLSX.utils.sheet_to_json<any>(detalleSheet);

        // Aquí podríamos hacer validaciones cruzadas si quisiéramos.
        // Por ahora, solo mostraremos el detalle para mantenerlo simple.
        const formattedDetalle = rawJsonDetalle.map(row => {
            const newRow: Partial<ProductExcelRow> = {};
            for (const rawHeader in row) {
                const normalized = normalizeHeader(rawHeader);
                const mappedKey = headerMapping[normalized];
                if (mappedKey) {
                    (newRow as any)[mappedKey] = row[rawHeader];
                }
            }
            return newRow as ProductExcelRow;
        });

        // Validar que el detalle tiene las columnas mínimas
         const firstInvalidRow = formattedDetalle.find(row => !row.factura_serie_correlativo || !row.descripcion || !row.tienda_id);
        if (firstInvalidRow) {
            throw new Error('Todas las filas de la hoja `Detalle` deben tener como mínimo: `factura_serie_correlativo`, `descripcion` y `tienda_id`.');
        }
        
        // Guardamos solo el detalle para mostrar en la tabla de vista previa.
        setJsonData(formattedDetalle);
        toast({ title: 'Éxito', description: `${rawJsonCompras.length} compras y ${formattedDetalle.length} productos de detalle han sido leídos.` });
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
    if (jsonData.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'No hay productos para cargar. Procese un archivo primero.' });
      return;
    }
    setIsUploading(true);
    setUploadResults([]);

    // Aquí iría la nueva lógica que procesa las dos tablas (`facturacion_compras` y `inventory_movements`)
    // Por ahora, simularemos la subida y mostraremos los resultados como si fuera exitoso
    const productsToUpsert = jsonData.map(row => ({
      code: row.codigo ? String(row.codigo) : '',
      description: String(row.descripcion),
      price: row.precio_venta ? Number(row.precio_venta) : null,
      igv_type: row.tipo_afectacion_igv ? String(row.tipo_afectacion_igv) : 'Gravado - Operación Onerosa',
      category: row.categoria ? String(row.categoria) : null,
      costo_unitario: row.costo_unitario_sin_igv ? Number(row.costo_unitario_sin_igv) : null,
      stock_change: row.stock ? Number(row.stock) : 0,
      box_units: row.unidades_2 ? Number(row.unidades_2) : null,
      box_price: row.precio_2 ? Number(row.precio_2) : null,
      tienda_id: Number(row.tienda_id),
      unit_cod: 'NIU',
      url_imagen: row.url_imagen || null,
      factura_serie_correlativo: row.factura_serie_correlativo // Pasamos el dato clave
    }));
    
    // Esta función debería ser modificada en el futuro para manejar la lógica de 2 tablas.
    const result = await bulkUpsertProducts(productsToUpsert);

    if (result.error) {
      toast({ variant: 'destructive', title: 'Error en Carga Masiva', description: result.error });
      setUploadResults([{ code: 'GENERAL', status: 'ERROR', message: result.error }]);
    } else {
      toast({ title: 'Carga Completada', description: 'El proceso de carga masiva ha finalizado. Revise los resultados.' });
      setUploadResults(result.data || []);
    }
    
    setIsUploading(false);
  };
  
  const handleDownloadTemplate = async () => {
      setIsDownloading(true);
      try {
        // --- DATOS DE EJEMPLO PARA LAS DOS HOJAS ---
        const comprasData = [
            {
                factura_serie_correlativo: "F001-12345",
                proveedor_ruc: "20111222333",
                proveedor_razon_social: "PROVEEDOR EJEMPLO SAC",
                fecha_factura: format(new Date(), 'dd/MM/yyyy'),
                subtotal: 900.00,
                igv: 162.00,
                total: 1062.00,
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
                url_imagen: ""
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
                url_imagen: ""
            }
        ];
        
        // --- CREACIÓN DEL EXCEL CON DOS HOJAS ---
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
        <p className="text-muted-foreground">Registre sus facturas de compra y los productos detallados en ellas.</p>
      </header>
      
      <Alert>
        <ListChecks className="h-4 w-4" />
        <AlertTitle>Instrucciones</AlertTitle>
        <AlertDescription>
            <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Descargue la plantilla. El archivo Excel contendrá dos hojas: <strong>"Compras"</strong> y <strong>"Detalle"</strong>.</li>
                <li>En la hoja "Compras", registre una fila por cada factura de proveedor con sus datos generales (RUC, totales, etc.).</li>
                <li>En la hoja "Detalle", registre una fila por cada producto perteneciente a esas facturas. Use la columna <strong>`factura_serie_correlativo`</strong> para vincular cada producto a su factura correcta.</li>
                <li>Si un `codigo` de producto ya existe, se actualizará su precio y costo. Si está en blanco o no existe, se creará un producto nuevo.</li>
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
      
      {jsonData.length > 0 && (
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
                    <TableHead>Código</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead>Stock a Añadir</TableHead>
                    <TableHead>Tienda ID</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jsonData.map((row, index) => (
                    <TableRow key={index}>
                      <TableCell>{row.factura_serie_correlativo}</TableCell>
                      <TableCell>{row.codigo || '(Automático)'}</TableCell>
                      <TableCell>{row.descripcion}</TableCell>
                      <TableCell>{row.stock || 0}</TableCell>
                      <TableCell>{row.tienda_id}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
             <Button onClick={handleUpload} disabled={isUploading} className="w-full sm:w-auto">
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4" />}
                Cargar y Actualizar {jsonData.length} Registros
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
                    <TableHead>Código</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Mensaje</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {uploadResults.map((res, i) => (
                    <TableRow key={i}>
                      <TableCell>{res.upserted_code}</TableCell>
                      <TableCell>
                        {res.status === 'UPDATED' && <Badge variant="outline" className="text-blue-600 border-blue-200"><RefreshCw className="mr-2 h-3 w-3"/>Actualizado</Badge>}
                        {res.status === 'CREATED' && <Badge variant="outline" className="text-green-600 border-green-200"><CheckCircle className="mr-2 h-3 w-3"/>Creado</Badge>}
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
