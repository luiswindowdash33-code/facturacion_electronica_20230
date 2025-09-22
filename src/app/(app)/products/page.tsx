
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, AlertTriangle, Box, PackagePlus, FilePenLine, Trash2, SlidersHorizontal, PlusCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProducts } from "./actions";

export type Product = {
  id: number;
  code: string;
  description: string;
  stock: number | null;
  price: number;
  box_price: number | null;
  box_units: number | null;
  igv_type: string;
  costo_unitario: number | null;
  category: string | null;
  tienda_id: number | null;
};

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const refreshProducts = async () => {
    setLoading(true);
    setError(null);
    try {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        let tiendaId: number | undefined = undefined;

        if (storedUser) {
            const user = JSON.parse(storedUser);
            // Solo filtramos por tienda si el usuario es un Colaborador
            if (user.role === 'Colaborador' && user.tienda_id) {
                tiendaId = user.tienda_id;
            }
        }
        
      const { data, error: fetchError } = await getProducts(tiendaId);

      if (fetchError) {
        throw new Error(fetchError);
      }
      setProducts(data || []);
    } catch (e: any) {
      setError(e.message);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProducts();
  }, []);
  
  const formatCurrency = (amount: number | null) => {
    if (amount === null || amount === undefined) return 'N/A';
    return `S/ ${amount.toFixed(2)}`;
  };

  return (
    <>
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
              <h1 className="text-3xl font-bold tracking-tight">Catálogo de Productos</h1>
              <p className="text-muted-foreground">Gestiona tus productos y su inventario.</p>
            </div>
             <Button>
              <PlusCircle className="h-4 w-4 mr-2"/>
              Nuevo Producto
            </Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>CÓDIGO</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="text-center">STOCK</TableHead>
                    <TableHead className="text-right">PRECIO</TableHead>
                    <TableHead className="text-center">ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-destructive">
                        <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Productos</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                  ) : products.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center">
                         <div className="flex flex-col items-center gap-2">
                            <Box className="h-8 w-8 text-muted-foreground"/>
                            <p className="font-semibold">No hay productos registrados</p>
                            <p className="text-muted-foreground text-sm">
                                Haga clic en 'Nuevo Producto' para empezar.
                            </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    products.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell>{product.code}</TableCell>
                        <TableCell className="font-medium">{product.description}</TableCell>
                        <TableCell className="text-center">{product.stock || 0}</TableCell>
                        <TableCell className="text-right">{formatCurrency(product.price)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2 justify-center">
                             <Button size="icon" variant="outline">
                              <FilePenLine className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="destructive">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
