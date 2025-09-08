
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';

export default function NewCreditNotePage() {
  return (
    <div className="flex flex-col gap-4 p-4 md:p-8">
       <header>
         <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="/invoices">Comprobantes</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Nota de Crédito</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Nueva Nota de Crédito</h1>
      </header>
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm mt-8">
        <div className="flex flex-col items-center gap-1 text-center py-24">
          <h3 className="text-2xl font-bold tracking-tight">
            Sección en Construcción
          </h3>
          <p className="text-sm text-muted-foreground">
            La funcionalidad para emitir notas de crédito estará disponible pronto.
          </p>
        </div>
      </div>
    </div>
  );
}
