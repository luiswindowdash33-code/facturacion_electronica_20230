
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, FilePenLine, Trash2, Loader2, PackageSearch, AlertTriangle, SlidersHorizontal, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProducts, createProduct, updateProduct, deleteProduct, getBranchesForForm, ProductPayload } from "./actions";
import { ProductForm } from "@/components/products/product-form";
import { StockAdjustmentForm } from "@/components/products/stock-adjustment-form";
import { adjustStock } from "./actions";
import type { Branch } from "../empresas/page";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export type Product = {
  id: number;
  code: string;
  description: string;
  price: number;
  costo_unitario: number | null;
  stock: number | null;
  igv_type: string;
  category: string | null;
  box_units: number | null;
  box_price: number | null;
  tienda_id: number | null;
  empresas: {
    id: number;
    name: string;
  } | null;
};

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        setCurrentUser(JSON.parse(storedUser));
    }
  }, []);

  const refreshData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [productsResult, branchesResult] = await Promise.all([
        getProducts(),
        getBranchesForForm()
      ]);
      
      if (productsResult.error) throw new Error(`Productos: ${productsResult.error}`);
      if (branchesResult.error) throw new Error(`Tiendas: ${branchesResult.error}`);

      setProducts(productsResult.data || []);
      setBranches(branchesResult.data || []);
    } catch (e: any) {
      setError(e.message);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const handleCreate = () => {
    setSelectedProduct(null);
    setIsCreating(true);
    setIsModalOpen(true);
  };

  const handleEdit = (product: Product) => {
    setSelectedProduct(product);
    setIsCreating(false);
    setIsModalOpen(true);
  };

  const handleOpenStockModal = (product: Product) => {
    setSelectedProduct(product);
    setIsStockModalOpen(true);
  };

  const handleSave = async (formData: any) => {
    // Helper para convertir valores a número o null
    const getNumericValue = (value: any): number | null => {
        if (value === null || value === undefined || value === '') return null;
        const num = parseFloat(value);
        return isNaN(num) ? null : num;
    };
    
    // Determinar el tienda_id basado en el rol del usuario
    let tiendaId: number | undefined;
    if (currentUser?.role === 'Administrador') {
        if (!formData.tienda_id) {
            toast({ variant: 'destructive', title: 'Error', description: 'Como Administrador, debe seleccionar una tienda.' });
            return;
        }
        tiendaId = Number(formData.tienda_id);
    } else if (currentUser?.role === 'Colaborador') {
        if (!currentUser.tienda_id) {
            toast({ variant: 'destructive', title: 'Error', description: 'Su usuario no tiene una tienda asignada.' });
            return;
        }
        tiendaId = Number(currentUser.tienda_id);
    } else {
        toast({ variant: 'destructive', title: 'Error de permisos', description: 'No tiene rol para realizar esta acción.' });
        return;
    }

    // Construir el payload con los tipos de datos correctos y el orden correcto de los argumentos
    const cleanedData: ProductPayload = {
        code: formData.code,
        description: formData.description,
        price: getNumericValue(formData.price)!, // Precio es obligatorio
        igv_type: formData.igv_type,
        category: formData.category || null,
        costo_unitario: getNumericValue(formData.costo_unitario),
        stock: isCreating ? (getNumericValue(formData.stock) as number | null ?? 0) : undefined,
        box_units: getNumericValue(formData.box_units) as number | null,
        box_price: getNumericValue(formData.box_price),
        tienda_id: tiendaId,
    };
    
    // Determinar la acción a realizar (crear o actualizar)
    const action = isCreating ? createProduct : (data: any) => updateProduct(selectedProduct!.id, data);
    const result = await action(cleanedData);
    
    if (result.error) {
      toast({ variant: 'destructive', title: `Error al ${isCreating ? 'crear' : 'actualizar'}`, description: result.error });
    } else {
      toast({ title: 'Éxito', description: `Producto ${isCreating ? 'creado' : 'actualizado'} correctamente.` });
      setIsModalOpen(false);
      await refreshData();
    }
  };


  const handleDelete = async (id: number) => {
    const result = await deleteProduct(id);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Producto eliminado correctamente.' });
      await refreshData();
    }
  };

  const handleAdjustStock = async (newStock: number, reason: string) => {
    if (!selectedProduct) return;
    const result = await adjustStock(selectedProduct.id, newStock, reason);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Stock actualizado correctamente.'});
      setIsStockModalOpen(false);
      await refreshData();
    }
  }

  const formatCurrency = (amount: number | null) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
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
                <BreadcrumbPage>Catálogo de Productos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-start justify-between mt-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Catálogo de Productos</h1>
              <p className="text-muted-foreground">Gestiona todos tus productos, precios y stock.</p>
            </div>
            <div className="flex gap-2">
                <Button variant="outline" asChild>
                  <Link href="/products/bulk-load">
                    <Upload className="h-4 w-4 mr-2"/>
                    Carga Masiva
                  </Link>
                </Button>
                <Button onClick={handleCreate}>
                    <PlusCircle className="h-4 w-4 mr-2"/>
                    Nuevo Producto
                </Button>
            </div>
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
                    <TableHead>CATEGORÍA</TableHead>
                    <TableHead>TIENDA</TableHead>
                    <TableHead className="text-center">STOCK</TableHead>
                    <TableHead className="text-right">PRECIO</TableHead>
                    <TableHead className="text-center">ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center text-destructive">
                        <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Productos</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                  ) : products.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center">
                         <div className="flex flex-col items-center gap-2">
                            <PackageSearch className="h-8 w-8 text-muted-foreground"/>
                            <p className="font-semibold">No hay productos registrados</p>
                            <p className="text-muted-foreground text-sm">Haga clic en 'Nuevo Producto' para empezar.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    products.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell>{product.code}</TableCell>
                        <TableCell className="font-medium">{product.description}</TableCell>
                        <TableCell>{product.category || '-'}</TableCell>
                        <TableCell>
                          {product.empresas?.name ? (
                            <Badge variant="outline">{product.empresas.name}</Badge>
                          ) : (
                            <Badge variant="destructive">Sin Asignar</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">{product.stock ?? 0}</TableCell>
                        <TableCell className="text-right font-semibold">{formatCurrency(product.price)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2 justify-center">
                             <Button size="icon" variant="outline" onClick={() => handleEdit(product)}>
                              <FilePenLine className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="outline" className="text-blue-600 border-blue-600/50 hover:bg-blue-50 hover:text-blue-700" onClick={() => handleOpenStockModal(product)}>
                              <SlidersHorizontal className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="destructive">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>¿Está seguro de eliminar?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Esta acción es permanente. Se eliminará el producto "{product.description}".
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(product.id)}>Eliminar</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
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

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{isCreating ? 'Nuevo Producto' : 'Editar Producto'}</DialogTitle>
            <DialogDescription>
                {isCreating ? 'Añade un nuevo producto a tu catálogo.' : 'Modifica la información del producto seleccionado.'}
            </DialogDescription>
          </DialogHeader>
          <ProductForm
            key={selectedProduct?.id || 'new'}
            product={selectedProduct}
            onSave={handleSave}
            onCancel={() => setIsModalOpen(false)}
            branches={branches}
            currentUser={currentUser}
           />
        </DialogContent>
      </Dialog>

      <Dialog open={isStockModalOpen} onOpenChange={setIsStockModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ajustar Stock de "{selectedProduct?.description}"</DialogTitle>
             <DialogDescription>
                Establece la nueva cantidad de stock para el producto. El sistema generará un movimiento de ajuste.
            </DialogDescription>
          </DialogHeader>
          <StockAdjustmentForm
            product={selectedProduct}
            onAdjust={handleAdjustStock}
            onCancel={() => setIsStockModalOpen(false)}
           />
        </DialogContent>
      </Dialog>
    </>
  );
}
