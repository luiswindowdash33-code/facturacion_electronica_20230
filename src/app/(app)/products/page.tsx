
import { Button } from "@/components/ui/button";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, AlertTriangle } from "lucide-react";
import { getProducts } from "./actions";
import { ProductsTable } from "@/components/products/products-table";
import { Card, CardContent } from "@/components/ui/card";

export const revalidate = 0;

export default async function ProductsPage() {
  const { data: initialProducts, error } = await getProducts();

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <header>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Productos</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex items-start justify-between mt-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
            <p className="text-muted-foreground">Gestiona el catálogo de productos y servicios.</p>
          </div>
        </div>
      </header>
      
      {error ? (
        <Card className="bg-destructive/10 border-destructive">
          <CardContent className="p-6 flex flex-col items-center justify-center text-center text-destructive">
            <AlertTriangle className="h-12 w-12 mb-4" />
            <h2 className="text-xl font-semibold">Error al Cargar Productos</h2>
            <p className="text-sm mt-2">{error}</p>
          </CardContent>
        </Card>
      ) : (
        <ProductsTable initialProducts={initialProducts} />
      )}
    </div>
  );
}
