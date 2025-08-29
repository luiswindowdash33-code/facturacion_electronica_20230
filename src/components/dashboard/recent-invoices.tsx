
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileArchive, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';

interface Invoice {
  id: string;
  fecha_emision: string;
  cliente_nombre: string;
  serie_correlativo: string;
  total: number;
  forma_pago: string;
  sunat_success: boolean;
  tipo_comprobante: string;
}

const mockData: Invoice[] = [
    { id: '1', fecha_emision: '2023-10-26T10:00:00Z', cliente_nombre: 'Empresa Ejemplo S.A.C.', serie_correlativo: 'F001-123', total: 450.50, forma_pago: 'Contado', sunat_success: true, tipo_comprobante: '01' },
    { id: '2', fecha_emision: '2023-10-25T11:30:00Z', cliente_nombre: 'Cliente de Prueba', serie_correlativo: 'B001-45', total: 120.00, forma_pago: 'Credito', sunat_success: true, tipo_comprobante: '03' },
    { id: '3', fecha_emision: '2023-10-24T15:00:00Z', cliente_nombre: 'Negocios y Servicios SRL', serie_correlativo: 'F001-122', total: 890.00, forma_pago: 'Contado', sunat_success: false, tipo_comprobante: '01' },
    { id: '4', fecha_emision: '2023-10-23T09:00:00Z', cliente_nombre: 'Juan Pérez', serie_correlativo: 'B001-44', total: 75.50, forma_pago: 'Contado', sunat_success: true, tipo_comprobante: '03' },
    { id: '5', fecha_emision: '2023-10-22T18:00:00Z', cliente_nombre: 'Comercializadora Andina', serie_correlativo: 'F001-121', total: 1250.00, forma_pago: 'Credito', sunat_success: true, tipo_comprobante: '01' },
];


export function RecentInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate fetching data
    const timer = setTimeout(() => {
      setInvoices(mockData);
      setLoading(false);
    }, 1000);

    return () => clearTimeout(timer);
  }, []);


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

  const renderSkeleton = () => (
    Array.from({ length: 5 }).map((_, index) => (
      <TableRow key={index}>
        <TableCell><Skeleton className="h-4 w-[80px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[150px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[100px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[70px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[90px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[90px]" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
      </TableRow>
    ))
  );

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
              <TableHead>PDF</TableHead>
              <TableHead>XML</TableHead>
              <TableHead>CDR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? renderSkeleton() : (
              invoices.length > 0 ? invoices.map((invoice) => (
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
                  <TableCell>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      disabled={true}
                    >
                      <FileText className="h-4 w-4 text-red-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      disabled={true} 
                    >
                      <FileArchive className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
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
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
