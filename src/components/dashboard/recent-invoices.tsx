import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, CheckCircle } from 'lucide-react';

const recentInvoices = [
  {
    date: '2023-11-05',
    type: 'Factura',
    client: 'Tech Solutions',
    documentNumber: 'F001-005',
    amount: 'S/ 250.00',
    status: 'Pagado',
    sunatStatus: 'Aceptado'
  },
  {
    date: '2023-11-04',
    type: 'Boleta',
    client: 'Innovate Co.',
    documentNumber: 'B001-008',
    amount: 'S/ 150.00',
    status: 'Pendiente',
    sunatStatus: 'Aceptado'
  },
  {
    date: '2023-11-02',
    type: 'Factura',
    client: 'Marketing Group',
    documentNumber: 'F001-004',
    amount: 'S/ 350.00',
    status: 'Pagado',
    sunatStatus: 'Aceptado'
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
              <TableHead>Fecha de Emisión</TableHead>
              <TableHead className="w-[350px]">Cliente</TableHead>
              <TableHead>Número</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>PDF</TableHead>
              <TableHead>XML</TableHead>
              <TableHead>CDR</TableHead>
              <TableHead>SUNAT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentInvoices.map((invoice, index) => (
              <TableRow key={index}>
                <TableCell className="py-2">{invoice.date}</TableCell>
                <TableCell className="py-2 font-medium">{invoice.client}</TableCell>
                <TableCell className="py-2">{invoice.documentNumber}</TableCell>
                <TableCell className="py-2">{invoice.amount}</TableCell>
                <TableCell className="py-2">
                  <Badge
                    variant={invoice.status === 'Pagado' ? 'default' : invoice.status === 'Pendiente' ? 'secondary' : 'destructive'}
                    className={invoice.status === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}
                  >
                    {invoice.status}
                  </Badge>
                </TableCell>
                <TableCell className="py-2">
                  <Button size="icon" variant="outline" className="border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-600">
                    <Download className="h-4 w-4" />
                  </Button>
                </TableCell>
                 <TableCell className="py-2">
                   <Button size="icon" variant="outline" className="border-blue-500/50 text-blue-500 hover:bg-blue-500/10 hover:text-blue-600">
                    <Download className="h-4 w-4" />
                  </Button>
                </TableCell>
                <TableCell className="py-2">
                   <Button size="icon" variant="outline" className="border-green-500/50 text-green-500 hover:bg-green-500/10 hover:text-green-600">
                    <Download className="h-4 w-4" />
                  </Button>
                </TableCell>
                <TableCell className="py-2">
                  <Button size="sm" variant="ghost" className="text-green-600 hover:text-green-700 hover:bg-green-500/10 px-2">
                    <CheckCircle className="h-4 w-4 mr-1"/>
                    {invoice.sunatStatus}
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
