
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, FileArchive, Download, CheckCircle, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

const mockInvoices = [
  {
    id: '1',
    fechaEmision: new Date(),
    client: { rznSocial: 'Schamberger Inc', numDoc: '20678834778' },
    serie: 'F001',
    correlativo: '123',
    tipoDoc: '01',
    mtoOperGravadas: 250.00,
    mtoIGV: 45.00,
    mtoImpVenta: 295.00,
    estado_pago: 'Pagado',
    sunat_success: true,
  },
  {
    id: '2',
    fechaEmision: new Date(),
    client: { rznSocial: 'Goodwin Group', numDoc: '20857778491' },
    serie: 'B001',
    correlativo: '45',
    tipoDoc: '03',
    mtoOperGravadas: 100.00,
    mtoIGV: 18.00,
    mtoImpVenta: 118.00,
    estado_pago: 'Pendiente',
    sunat_success: true,
  },
  {
    id: '3',
    fechaEmision: new Date(),
    client: { rznSocial: 'Lindgren-Huel', numDoc: '10621413901' },
    serie: 'F001',
    correlativo: '124',
    tipoDoc: '01',
    mtoOperGravadas: 500.00,
    mtoIGV: 90.00,
    mtoImpVenta: 590.00,
    estado_pago: 'Pagado',
    sunat_success: false,
  },
  {
    id: '4',
    fechaEmision: new Date(),
    client: { rznSocial: 'Rohan Group', numDoc: '10283198931' },
    serie: 'FC01',
    correlativo: '22',
    tipoDoc: '07', // Nota de Crédito
    mtoOperGravadas: -100.00,
    mtoIGV: -18.00,
    mtoImpVenta: -118.00,
    estado_pago: 'Anulado',
    sunat_success: true,
  },
];


export function RecentInvoices() {

  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (date: Date) => {
    return format(date, 'dd/MM/yyyy');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comprobantes Recientes</CardTitle>
        <CardDescription>
          Un resumen de tus facturas y boletas más recientes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>F. Emisión</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Documento</TableHead>
              <TableHead>Subtotal</TableHead>
              <TableHead>IGV</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>PAGO</TableHead>
              <TableHead>SUNAT</TableHead>
              <TableHead>PDF</TableHead>
              <TableHead>XML</TableHead>
              <TableHead>CDR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockInvoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>{formatDate(invoice.fechaEmision)}</TableCell>
                  <TableCell className="font-medium">{invoice.client?.rznSocial || 'N/A'}</TableCell>
                  <TableCell>{`${invoice.serie}-${invoice.correlativo}`}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoOperGravadas)}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoIGV)}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoImpVenta)}</TableCell>
                  <TableCell>
                     <Badge variant={invoice.estado_pago === 'Pagado' ? 'default' : 'secondary'} className={invoice.estado_pago === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}>
                      {invoice.estado_pago}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={invoice.sunat_success ? 'default' : 'destructive'} className={invoice.sunat_success ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                       {invoice.sunat_success ? <CheckCircle className="h-3 w-3 mr-1"/> : <AlertCircle className="h-3 w-3 mr-1"/>}
                       {invoice.sunat_success ? 'Aceptado' : 'Rechazado'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => alert(`Descargar PDF de ${invoice.serie}-${invoice.correlativo}`)}>
                      <FileText className="h-4 w-4 text-red-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => alert(`Descargar XML de ${invoice.serie}-${invoice.correlativo}`)}>
                      <FileArchive className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => alert(`Descargar CDR de ${invoice.serie}-${invoice.correlativo}`)}>
                      <Download className="h-4 w-4 text-green-600" />
                    </Button>
                  </TableCell>
                </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
