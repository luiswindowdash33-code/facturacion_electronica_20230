import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, FileDown } from "lucide-react";

const invoices = [
  { id: 'F001-00123', client: 'Soluciones Tech Perú S.A.C.', issueDate: '2023-10-26', total: 'S/ 1,500.00', status: 'Pagado' },
  { id: 'B001-00456', client: 'Innovate Latam Co.', issueDate: '2023-10-25', total: 'S/ 850.50', status: 'Pendiente' },
  { id: 'F001-00122', client: 'Grupo Marketing Digital EIRL', issueDate: '2023-10-24', total: 'S/ 2,300.00', status: 'Pagado' },
  { id: 'F001-00121', client: 'Alpha Corp Sucursal Perú', issueDate: '2023-10-22', total: 'S/ 5,120.00', status: 'Vencido' },
  { id: 'B001-00455', client: 'Beta Logistics LLC', issueDate: '2023-10-20', total: 'S/ 450.00', status: 'Pagado' },
];

export default function InvoicesPage() {
  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Comprobantes</h1>
          <p className="text-muted-foreground">Gestiona tus facturas y boletas electrónicas.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline">
            <FileDown className="mr-2 h-4 w-4" />
            Exportar
          </Button>
          <Button>
            <PlusCircle className="mr-2 h-4 w-4" />
            Nuevo Comprobante
          </Button>
        </div>
      </header>
       <Card>
        <CardHeader>
          <CardTitle>Lista de Comprobantes</CardTitle>
          <CardDescription>Aquí puedes ver y buscar todos tus comprobantes emitidos.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serie y Número</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Fecha de Emisión</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-medium">{invoice.id}</TableCell>
                  <TableCell>{invoice.client}</TableCell>
                  <TableCell>{invoice.issueDate}</TableCell>
                  <TableCell>{invoice.total}</TableCell>
                  <TableCell>
                     <Badge variant={
                      invoice.status === 'Pagado' ? 'default' : invoice.status === 'Pendiente' ? 'secondary' : 'destructive'
                    } className={invoice.status === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : invoice.status === 'Pendiente' ? 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                      {invoice.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
