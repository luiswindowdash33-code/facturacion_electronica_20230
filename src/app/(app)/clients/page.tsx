import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle } from "lucide-react";

const clients = [
  { id: 'CLI-001', name: 'Soluciones Tech Perú S.A.C.', ruc: '20601234567', email: 'contacto@techperu.com', phone: '+51 987654321' },
  { id: 'CLI-002', name: 'Innovate Latam Co.', ruc: '20509876543', email: 'admin@innovatelatam.com', phone: '+51 912345678' },
  { id: 'CLI-003', name: 'Grupo Marketing Digital EIRL', ruc: '20401122334', email: 'info@gmd.pe', phone: '+51 998877665' },
  { id: 'CLI-004', name: 'Alpha Corp Sucursal Perú', ruc: '20304455667', email: 'peru@alphacorp.com', phone: '+51 945612378' },
  { id: 'CLI-005', name: 'Beta Logistics LLC', ruc: '20207788990', email: 'logistica@betallc.pe', phone: '+51 932165498' },
];

export default function ClientsPage() {
  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>
          <p className="text-muted-foreground">Gestiona tus clientes registrados.</p>
        </div>
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Nuevo Cliente
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Clientes</CardTitle>
          <CardDescription>Aquí puedes ver y buscar todos tus clientes.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre / Razón Social</TableHead>
                <TableHead>RUC</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Teléfono</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => (
                <TableRow key={client.id}>
                  <TableCell className="font-medium">{client.name}</TableCell>
                  <TableCell>{client.ruc}</TableCell>
                  <TableCell>{client.email}</TableCell>
                  <TableCell>{client.phone}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
