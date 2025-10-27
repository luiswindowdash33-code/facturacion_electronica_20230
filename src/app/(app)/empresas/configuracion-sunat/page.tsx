
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Construction } from 'lucide-react';

export default function SunatConfigPage() {
  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header>
        <Breadcrumb>
            <BreadcrumbList>
            <BreadcrumbItem>
                <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
                <BreadcrumbPage>Empresa</BreadcrumbPage>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
                <BreadcrumbPage>Configuración SUNAT</BreadcrumbPage>
            </BreadcrumbItem>
            </BreadcrumbList>
        </Breadcrumb>
        <div className="flex justify-between items-start mt-4">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Configuración Fiscal y SUNAT</h1>
                <p className="text-muted-foreground">Gestión centralizada de credenciales, certificado y logo.</p>
            </div>
        </div>
      </header>

      <Card className="flex flex-col items-center justify-center text-center p-8 min-h-[400px]">
        <Construction className="h-16 w-16 text-amber-500 mb-4" />
        <CardTitle className="text-2xl mb-2">Página en Construcción</CardTitle>
        <CardDescription className="max-w-md">
          Estamos trabajando para traer esta sección. Aquí podrás configurar tus credenciales de SUNAT,
          subir tu certificado digital y personalizar el logo de tu empresa para los comprobantes.
        </CardDescription>
      </Card>

    </div>
  );
}
