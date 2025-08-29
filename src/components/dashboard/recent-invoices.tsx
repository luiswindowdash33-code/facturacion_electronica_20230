
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileArchive, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

// Datos de ejemplo para reemplazar la conexión a Supabase
const mockInvoices = [
  {
    id: '1',
    fecha_emision: new Date().toISOString(),
    cliente_nombre: 'Cliente de Ejemplo S.A.C.',
    serie_correlativo: 'F001-001',
    total: 295.00,
    forma_pago: 'Contado',
    sunat_success: true,
    tipo_comprobante: '01',
  },
  {
    id: '2',
    fecha_emision: new Date(new Date().setDate(new Date().getDate() - 1)).toISOString(),
    cliente_nombre: 'Otro Cliente EIRL',
    serie_correlativo: 'B001-002',
    total: 88.50,
    forma_pago: 'Contado',
    sunat_success: true,
    tipo_comprobante: '03',
  },
  {
    id: '3',
    fecha_emision: new Date(new Date().setDate(new Date().getDate() - 2)).toISOString(),
    cliente_nombre: 'Comercial ABC',
    serie_correlativo: 'F001-003',
    total: 1200.00,
    forma_pago: 'Crédito',
    sunat_success: false,
    tipo_comprobante: '01',
  },
   {
    id: '4',
    fecha_emision: new Date(new Date().setDate(new Date().getDate() - 3)).toISOString(),
    cliente_nombre: 'Servicios Generales XYZ',
    serie_correlativo: 'FC01-001',
    total: 295.00,
    forma_pago: 'Contado',
    sunat_success: true,
    tipo_comprobante: '07',
  },
];


export function RecentInvoices() {

  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return format(date, 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comprobantes Recientes</CardTitle>
        <CardDescription>
          Un resumen de tus facturas y boletas más recientes (datos de ejemplo).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>F. Emisión</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Documento</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>PAGO</TableHead>
              <TableHead>SUNAT</TableHead>
              <TableHead className="text-center">PDF</TableHead>
              <TableHead className="text-center">XML</TableHead>
              <TableHead className="text-center">CDR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockInvoices.length > 0 ? mockInvoices.map((invoice: any) => (
              <TableRow key={invoice.id}>
                <TableCell>{formatDate(invoice.fecha_emision)}</TableCell>
                <TableCell className="font-medium">{invoice.cliente_nombre || 'N/A'}</TableCell>
                <TableCell>{invoice.serie_correlativo}</TableCell>
                <TableCell>{formatCurrency(invoice.total)}</TableCell>
                <TableCell>
                  { invoice.tipo_comprobante !== '07' &&
                    <Badge variant={invoice.forma_pago === 'Contado' ? 'default' : 'secondary'} className={invoice.forma_pago === 'Contado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}>
                      {invoice.forma_pago === 'Contado' ? 'Pagado' : 'Pendiente'}
                    </Badge>
                  }
                </TableCell>
                <TableCell>
                  <Badge variant={invoice.sunat_success ? 'default' : 'destructive'} className={invoice.sunat_success ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                      {invoice.sunat_success ? <CheckCircle className="h-3 w-3 mr-1"/> : <AlertCircle className="h-3 w-3 mr-1"/>}
                      {invoice.sunat_success ? 'Aceptado' : 'Error'}
                  </Badge>
                </TableCell>
                <TableCell className="text-center">
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    disabled={true}
                  >
                    <FileText className="h-4 w-4 text-red-600" />
                  </Button>
                </TableCell>
                <TableCell className="text-center">
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    disabled={true}
                  >
                    <FileArchive className="h-4 w-4 text-blue-600" />
                  </Button>
                </TableCell>
                <TableCell className="text-center">
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    disabled={true}
                  >
                    <Download className="h-4 w-4 text-green-600" />
                  </Button>
                </TableCell>
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center">
                  No se encontraron comprobantes.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
