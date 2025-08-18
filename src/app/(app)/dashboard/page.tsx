import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DollarSign, Users, FileText, Activity } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const recentInvoices = [
  { id: 'F001-005', docType: 'Factura', client: 'Tech Solutions', amount: 'S/ 250.00', status: 'Pagado', date: '2023-11-05', situation: 'Aceptado' },
  { id: 'B001-008', docType: 'Boleta', client: 'Innovate Co.', amount: 'S/ 150.00', status: 'Pendiente', date: '2023-11-04', situation: 'Aceptado' },
  { id: 'F001-004', docType: 'Factura', client: 'Marketing Group', amount: 'S/ 350.00', status: 'Pagado', date: '2023-11-02', situation: 'Aceptado' },
  { id: 'F001-003', docType: 'Factura', client: 'Alpha Corp', amount: 'S/ 450.00', status: 'Pagado', date: '2023-11-01', situation: 'Aceptado' },
  { id: 'B001-007', docType: 'Boleta', client: 'Beta LLC', amount: 'S/ 200.00', status: 'Vencido', date: '2023-10-30', situation: 'Aceptado' },
];

export default function DashboardPage() {
  return (
    <div className="w-full max-w-7xl mx-auto mt-8">
      <div className="flex flex-col gap-8">
        <header className="p-4 md:p-8 md:pb-0">
          <h1 className="text-3xl font-bold tracking-tight">Bienvenido, Usuario Demo</h1>
          <p className="text-muted-foreground">Empresa: Mi Negocio S.A.C.</p>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 p-4 md:p-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ingresos Totales</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">S/ 45,231.89</div>
              <p className="text-xs text-muted-foreground">+20.1% desde el mes pasado</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Clientes Activos</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">+235</div>
              <p className="text-xs text-muted-foreground">+18.1% desde el mes pasado</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Facturas Pendientes</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">12</div>
              <p className="text-xs text-muted-foreground">+19% desde el mes pasado</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Actividad Reciente</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">+573</div>
              <p className="text-xs text-muted-foreground">+201 desde la última hora</p>
            </CardContent>
          </Card>
        </div>

        <div className="p-4 md:p-8 md:pt-0">
            <Card>
            <CardHeader>
                <CardTitle>Comprobantes Recientes</CardTitle>
                <CardDescription>Un resumen de tus facturas y boletas más recientes.</CardDescription>
            </CardHeader>
            <CardContent>
                <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Tipo Doc.</TableHead>
                    <TableHead className="w-[250px]">Cliente</TableHead>
                    <TableHead>N° de documento</TableHead>
                    <TableHead>Monto</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Situación</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {recentInvoices.map((invoice) => (
                    <TableRow key={invoice.id}>
                        <TableCell>{invoice.date}</TableCell>
                        <TableCell>{invoice.docType}</TableCell>
                        <TableCell>{invoice.client}</TableCell>
                        <TableCell className="font-medium">{invoice.id}</TableCell>
                        <TableCell>{invoice.amount}</TableCell>
                        <TableCell>
                        <Badge variant={
                            invoice.status === 'Pagado' ? 'default' : invoice.status === 'Pendiente' ? 'secondary' : 'destructive'
                        } className={invoice.status === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : invoice.status === 'Pendiente' ? 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                            {invoice.status}
                        </Badge>
                        </TableCell>
                        <TableCell>
                        <Badge className="bg-accent text-accent-foreground hover:bg-accent/80">
                            {invoice.situation}
                        </Badge>
                        </TableCell>
                    </TableRow>
                    ))}
                </TableBody>
                </Table>
            </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
