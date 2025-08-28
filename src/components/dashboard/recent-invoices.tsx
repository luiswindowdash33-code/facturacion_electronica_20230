
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';

const invoices = [
  {
    cliente: 'Liam Johnson',
    email: 'liam@example.com',
    total: 'S/ 250.00',
    estado: 'Pagado',
    numero: 'F001-001'
  },
  {
    cliente: 'Olivia Smith',
    email: 'olivia@example.com',
    total: 'S/ 150.00',
    estado: 'Pendiente',
    numero: 'B001-002'
  },
  {
    cliente: 'Noah Williams',
    email: 'noah@example.com',
    total: 'S/ 350.00',
    estado: 'Pagado',
    numero: 'F001-003'
  },
  {
    cliente: 'Emma Brown',
    email: 'emma@example.com',
    total: 'S/ 450.00',
    estado: 'Pagado',
    numero: 'F001-004'
  },
  {
    cliente: 'Ava Jones',
    email: 'ava@example.com',
    total: 'S/ 550.00',
    estado: 'Pendiente',
    numero: 'B001-005'
  },
];


export function RecentInvoices() {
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
              <TableHead className="w-[350px]">Cliente</TableHead>
              <TableHead>Número</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Descargar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((invoice) => (
              <TableRow key={invoice.numero}>
                <TableCell className="font-medium">{invoice.cliente}</TableCell>
                <TableCell>{invoice.numero}</TableCell>
                <TableCell>
                  <Badge variant={invoice.estado === 'Pagado' ? 'default' : 'secondary'} className={invoice.estado === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}>
                    {invoice.estado}
                  </Badge>
                </TableCell>
                <TableCell>{invoice.total}</TableCell>
                <TableCell>
                  <Button size="icon" variant="outline">
                    <Download className="h-4 w-4" />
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
