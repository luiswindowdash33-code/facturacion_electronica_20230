
'use client';

import { useState } from 'react';
import * as XLSX from 'xlsx';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FileUp, ListChecks, Loader2, AlertTriangle, Download, Upload } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createProduct, ProductPayload } from '../actions';

type ProductExcelRow = {
  codigo: string;
  descripcion: string;
  precio_venta: number;
  tipo_afectacion_igv: string;
  tienda_id: number;
  categoria?: string;
  costo_unitario?: number;
  stock_inicial?: number;
  unidades_caja?: number;
  precio_caja?: number;
};

// Helper function to normalize header names for robust mapping
const normalizeHeader = (header: string) => {
  return header
    .toLowerCase()
    .normalize("NFD") // Decompose accented characters
    .replace(/[\u0300-\u036f]/g, "") // Remove diacritical marks
    .replace(/_/g, " ") // replace underscores with spaces
    .replace(/\s+/g, '') // remove spaces
};

// Maps normalized headers to our desired object keys
const headerMapping: { [key: string]: keyof ProductExcelRow } = {
  'codigo': 'codigo',
  'descripcion': 'descripcion',
  'costounitario': 'costo_unitario',
  'stockinicial': 'stock_inicial', // 'stock_inicial' in Excel maps to 'stock_inicial'
  'cantidad': 'stock_inicial', // Also accept 'cantidad' for stock
  'precioventa': 'precio_venta',
  'precio': 'precio_venta', // Also accept 'precio' for sale price
  'afectacionigv': 'tipo_afectacion_igv',
  'categoria': 'categoria',
  'preciocaja': 'precio_caja',
  'unidadescaja': 'unidades_caja',
  'tiendaid': 'tienda_id'
};

export default function BulkLoadPage() {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [jsonData, setJsonData] = useState<ProductExcelRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
      setJsonData([]);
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
        
        // Let xlsx library convert sheet to JSON objects directly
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
        
        // Validation check
        const firstInvalidRow = formattedJson.find(row => !row.codigo || !row.descripcion || !row.precio_venta || !row.tienda_id);
        if (firstInvalidRow) {
            throw new Error('Todas las filas deben tener como mínimo: código, descripción, precio_venta y tienda_id.');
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
    let successCount = 0;
    let errorCount = 0;

    for (const row of jsonData) {
      const productPayload: ProductPayload = {
        code: String(row.codigo),
        description: String(row.descripcion),
        price: Number(row.precio_venta),
        igv_type: String(row.tipo_afectacion_igv || 'Gravado - Operación Onerosa'),
        category: row.categoria ? String(row.categoria) : null,
        costo_unitario: row.costo_unitario ? Number(row.costo_unitario) : null,
        stock: row.stock_inicial ? Number(row.stock_inicial) : 0,
        box_units: row.unidades_caja ? Number(row.unidades_caja) : null,
        box_price: row.precio_caja ? Number(row.precio_caja) : null,
        tienda_id: Number(row.tienda_id),
      };
      
      const result = await createProduct(productPayload);
      if (result.success) {
        successCount++;
      } else {
        errorCount++;
        console.error(`Error al cargar producto ${row.codigo}:`, result.error);
        toast({
          variant: 'destructive',
          title: `Error al cargar ${row.codigo}`,
          description: result.error,
        });
      }
    }

    setIsUploading(false);
    toast({
      title: 'Carga Completada',
      description: `${successCount} productos cargados exitosamente. ${errorCount} errores.`,
    });
    
    if (errorCount === 0) {
      setJsonData([]);
      setFile(null);
    }
  };
  
  const handleDownloadTemplate = () => {
      const templateData = [
          {
              codigo: "PROD001",
              descripcion: "Producto de Ejemplo 1",
              costo_unitario: 80.00,
              stock_inicial: 100,
              precio_venta: 120.50,
              afectacion_igv: "Gravado - Operación Onerosa",
              categoria: "Ejemplo",
              precio_caja: 1400.00,
              unidades_caja: 12,
              tienda_id: 1,
          }
      ];
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "PlantillaProductos");
      XLSX.writeFile(workbook, "plantilla_productos.xlsx");
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Carga Masiva de Productos</h1>
        <p className="text-muted-foreground">Añade productos a tu catálogo subiendo un archivo Excel.</p>
      </header>
      
      <Alert>
        <ListChecks className="h-4 w-4" />
        <AlertTitle>Instrucciones</AlertTitle>
        <AlertDescription>
            <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Descargue la plantilla de Excel para asegurarse de que el formato es correcto.</li>
                <li>Llene el archivo con los datos de sus productos. Las columnas `codigo`, `descripcion`, `precio_venta` y `tienda_id` son obligatorias.</li>
                <li>La columna `stock_inicial` se usará para el inventario inicial del producto.</li>
                <li>Seleccione el archivo, haga clic en "Procesar Archivo" y revise los datos.</li>
                <li>Una vez verificado, haga clic en "Cargar Productos" para importarlos al sistema.</li>
            </ol>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Paso 1: Seleccionar y Procesar Archivo</CardTitle>
          <CardDescription>Elija el archivo .xlsx o .xls que contiene los datos de los productos.</CardDescription>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-2">
                <Label htmlFor="excel-file">Archivo Excel</Label>
                <Input id="excel-file" type="file" accept=".xlsx, .xls" onChange={handleFileChange} />
            </div>
             <Button onClick={handleProcessFile} disabled={!file || isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileUp className="mr-2 h-4 w-4" />}
                Procesar Archivo
            </Button>
            <Button variant="outline" onClick={handleDownloadTemplate}>
                <Download className="mr-2 h-4 w-4"/>
                Descargar Plantilla
            </Button>
        </CardContent>
      </Card>
      
      {jsonData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Paso 2: Revisar y Cargar Productos</CardTitle>
            <CardDescription>Verifique los datos leídos del archivo. Si todo es correcto, proceda con la carga.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-96 overflow-auto border rounded-md">
              <Table>
                <TableHeader className="sticky top-0 bg-muted">
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead>Precio Venta</TableHead>
                    <TableHead>Stock Inicial</TableHead>
                    <TableHead>Tienda ID</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jsonData.map((row, index) => (
                    <TableRow key={index}>
                      <TableCell>{row.codigo}</TableCell>
                      <TableCell>{row.descripcion}</TableCell>
                      <TableCell>{row.precio_venta}</TableCell>
                      <TableCell>{row.stock_inicial || 0}</TableCell>
                      <TableCell>{row.tienda_id}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
             <Button onClick={handleUpload} disabled={isUploading} className="w-full sm:w-auto">
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4" />}
                Cargar {jsonData.length} Productos
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
