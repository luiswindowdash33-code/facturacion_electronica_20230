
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


type ProductExcelRow = {
  factura_serie_correlativo?: string;
  proveedor_ruc?: string;
  proveedor_razon_social?: string;
  fecha_factura?: string;
  subtotal_factura?: number;
  igv_factura?: number;
  total_factura?: number;
  codigo?: string;
  descripcion: string;
  precio_venta: number;
  tipo_afectacion_igv: string;
  tienda_id: number;
  categoria?: string;
  costo_unitario_sin_igv?: number;
  stock?: number;
  unidades_2?: number;
  precio_2?: number;
};

const normalizeHeader = (header: string) => {
  return header
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, '');
};

const headerMapping: { [key: string]: keyof ProductExcelRow } = {
  'facturaseriecorrelativo': 'factura_serie_correlativo',
  'proveedorruc': 'proveedor_ruc',
  'proveedorrazonsocial': 'proveedor_razon_social',
  'fechafactura': 'fecha_factura',
  'subtotalfactura': 'subtotal_factura',
  'igvfactura': 'igv_factura',
  'totalfactura': 'total_factura',
  'codigo': 'codigo',
  'descripcion': 'descripcion',
  'costounitariosinigv': 'costo_unitario_sin_igv',
  'stock': 'stock',
  'stockinicial': 'stock',
  'cantidad': 'stock',
  'precioventa': 'precio_venta',
  'precio': 'precio_venta',
  'afectacionigv': 'tipo_afectacion_igv',
  'categoria': 'categoria',
  'precio2': 'precio_2',
  'unidades2': 'unidades_2',
  'tiendaid': 'tienda_id'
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
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        const rawJson = XLSX.utils.sheet_to_json<any>(worksheet);

        const formattedJson = rawJson.map(row => {
          const newRow: Partial<ProductExcelRow> = {};
          for (const rawHeader in row) {
            const normalized = normalizeHeader(rawHeader);
            const mappedKey = headerMapping[normalized];
            if (mappedKey) {
              // @ts-ignore
              newRow[mappedKey] = row[rawHeader];
            }
          }
          return newRow as ProductExcelRow;
        });
        
        const firstInvalidRow = formattedJson.find(row => !row.descripcion || !row.tienda_id);
        if (firstInvalidRow) {
            throw new Error('Todas las filas deben tener como mínimo: `descripcion` y `tienda_id`.');
        }

        setJsonData(formattedJson);
        toast({ title: 'Éxito', description: `${formattedJson.length} productos han sido leídos y están listos para ser cargados.` });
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
      url_imagen: null,
      // Nuevos campos para la factura de compra
      factura_serie_correlativo: row.factura_serie_correlativo,
      proveedor_ruc: row.proveedor_ruc,
      proveedor_razon_social: row.proveedor_razon_social,
      fecha_factura: row.fecha_factura,
    }));
    
    // Aquí la función `bulkUpsertProducts` debería ser modificada para manejar la creación
    // en `facturacion_compras` y `inventory_movements`.
    // Por ahora, solo se enviarán los datos.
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
        const { data: productsData, error } = await getProducts();
        if (error) throw new Error(error);

        const masterData = productsData.map(p => ({
            codigo: p.code,
            descripcion: p.description,
            categoria: p.category,
        }));

        const templateData = [
            {
                factura_serie_correlativo: "F001-12345",
                proveedor_ruc: "20111222333",
                proveedor_razon_social: "PROVEEDOR EJEMPLO SAC",
                fecha_factura: format(new Date(), 'dd/MM/yyyy'),
                subtotal_factura: 900.00,
                igv_factura: 162.00,
                total_factura: 1062.00,
                codigo: "P001",
                descripcion: "Producto de Ejemplo 1",
                stock: 10,
                costo_unitario_sin_igv: 80.00,
                precio_venta: 120.50,
                afectacion_igv: "Gravado - Operación Onerosa",
                categoria: "Ejemplo",
                tienda_id: 1,
                unidades_2: 6,
                precio_2: 700.00
            },
            {
                factura_serie_correlativo: "F001-12345",
                proveedor_ruc: "20111222333",
                proveedor_razon_social: "PROVEEDOR EJEMPLO SAC",
                fecha_factura: format(new Date(), 'dd/MM/yyyy'),
                subtotal_factura: 900.00,
                igv_factura: 162.00,
                total_factura: 1062.00,
                codigo: "P002",
                descripcion: "Producto de Ejemplo 2 (misma factura)",
                stock: 5,
                costo_unitario_sin_igv: 150.00,
                precio_venta: 200.00,
                afectacion_igv: "Gravado - Operación Onerosa",
                categoria: "Ejemplo",
                tienda_id: 1,
                unidades_2: null,
                precio_2: null
            }
        ];
        
        const wsTemplate = XLSX.utils.json_to_sheet(templateData);
        const wsMaster = XLSX.utils.json_to_sheet(masterData);
        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(workbook, wsTemplate, "PlantillaCargaCompras");
        XLSX.utils.book_append_sheet(workbook, wsMaster, "MaestraProductos");
        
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
              <BreadcrumbPage>Carga Masiva</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Carga y Actualización Masiva</h1>
        <p className="text-muted-foreground">Crea nuevos productos o actualiza el stock y precios de existentes.</p>
      </header>
      
      <Alert>
        <ListChecks className="h-4 w-4" />
        <AlertTitle>Instrucciones</AlertTitle>
        <AlertDescription>
            <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Descargue la plantilla actualizada. Ahora incluye columnas para la factura de compra.</li>
                <li>Llene los datos de la factura (`factura_serie_correlativo`, `proveedor_ruc`, etc.) para cada producto que pertenezca a ella. Puede repetir esta información en varias filas.</li>
                <li>Si un `codigo` de producto ya existe en la tienda, se **actualizará**. Si el código está en blanco o no existe, se **creará** un producto nuevo.</li>
                <li>La columna `stock` representa la cantidad a **añadir** al stock actual o el stock inicial para productos nuevos.</li>
                <li><strong className='text-destructive'>¡Importante!</strong> Todas las filas deben tener un `factura_serie_correlativo` para que el sistema pueda agruparlas y calcular el IGV de compra correctamente.</li>
            </ol>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Paso 1: Seleccionar y Procesar Archivo</CardTitle>
          <CardDescription>Elija el archivo .xlsx o .xls que contiene los datos de los productos y las facturas de compra.</CardDescription>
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
            <CardTitle>Paso 2: Revisar y Cargar</CardTitle>
            <CardDescription>Verifique los datos leídos del archivo. Si todo es correcto, proceda con la carga.</CardDescription>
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

