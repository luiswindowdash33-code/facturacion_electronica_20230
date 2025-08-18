import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const recentInvoices = [
  {
    date: '2023-11-05',
    type: 'Factura',
    client: 'Tech Solutions',
    documentNumber: 'F001-005',
    amount: 'S/ 250.00',
    status: 'Pagado',
  },
  {
    date: '2023-11-04',
    type: 'Boleta',
    client: 'Innovate Co.',
    documentNumber: 'B001-008',
    amount: 'S/ 150.00',
    status: 'Pendiente',
  },
  {
    date: '2023-11-02',
    type: 'Factura',
    client: 'Marketing Group',
    documentNumber: 'F001-004',
    amount: 'S/ 350.00',
    status: 'Pagado',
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
              <TableHead>Fecha</TableHead>
              <TableHead>Tipo Doc.</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>N° de documento</TableHead>
              <TableHead>Monto</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Situación</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentInvoices.map((invoice, index) => (
              <TableRow key={index}>
                <TableCell className="py-2">{invoice.date}</TableCell>
                <TableCell className="py-2">{invoice.type}</TableCell>
                <TableCell className="py-2">{invoice.client}</TableCell>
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
                  <Button size="sm">Aceptado</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
