
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, FilePenLine, Trash2, Loader2, PackageSearch, AlertTriangle, SlidersHorizontal, Upload, ArrowDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createProduct, updateProduct, deleteProduct, getBranchesForForm, ProductPayload, adjustStock } from "./actions";
import { getProducts } from "./queries"; // <-- CAMBIO: Importar desde el nuevo archivo
import { ProductForm } from "@/components/products/product-form";
import { StockAdjustmentForm } from "@/components/products/stock-adjustment-form";
import { StockCorrectionForm } from "@/components/products/stock-correction-form";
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
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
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

      setAllProducts(productsResult.data || []);
      setBranches(branchesResult.data || []);
    } catch (e: any) {
      setError(e.message);
      setAllProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const products = useMemo(() => {
    if (loading || !currentUser) return [];
    if (currentUser.role === 'Administrador') {
      return allProducts;
    }
    return allProducts.filter(p => p.tienda_id === currentUser.tienda_id);
  }, [allProducts, currentUser, loading]);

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

  const handleOpenPurchaseModal = (product: Product) => {
    setSelectedProduct(product);
    setIsPurchaseModalOpen(true);
  };

  const handleOpenCorrectionModal = (product: Product) => {
    setSelectedProduct(product);
    setIsCorrectionModalOpen(true);
  };

  const handleSave = async (formData: any) => {
    const getNumericValue = (value: any): number | null => {
        if (value === null || value === undefined || value === '') return null;
        const num = Number(value);
        return isNaN(num) ? null : num;
    };
    
    let tiendaId: number | null = null;
    if (currentUser?.role === 'Administrador') {
        if (!formData.tienda_id) {
            toast({ variant: 'destructive', title: 'Error', description: 'Como Administrador, debe seleccionar una tienda.' });
            return;
        }
        tiendaId = Number(formData.tienda_id);
    } else if (currentUser?.tienda_id) {
        tiendaId = Number(currentUser.tienda_id);
    } else {
        toast({ variant: 'destructive', title: 'Error de usuario', description: 'Su usuario no tiene una tienda asignada.'});
        return;
    }

    const payload: ProductPayload = {
        code: formData.code,
        description: formData.description,
        price: getNumericValue(formData.price)!,
        igv_type: formData.igv_type,
        category: formData.category || null,
        costo_unitario: getNumericValue(formData.costo_unitario),
        stock: isCreating ? (getNumericValue(formData.stock) ?? 0) : undefined, // Stock se maneja aparte en edición
        box_units: getNumericValue(formData.box_units),
        box_price: getNumericValue(formData.box_price),
        tienda_id: tiendaId,
    };
    
    const action = isCreating ? createProduct : (data: any) => updateProduct(selectedProduct!.id, data);
    const result = await action(payload);
    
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

  const handlePurchase = async (quantityChange: number, reason: string, newUnitCost?: number | null) => {
    if (!selectedProduct) return;
    const result = await adjustStock(selectedProduct.id, quantityChange, reason, newUnitCost);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Compra registrada y stock actualizado.'});
      setIsPurchaseModalOpen(false);
      await refreshData();
    }
  }

  const handleCorrection = async (newStock: number, reason: string) => {
    if (!selectedProduct || selectedProduct.stock === null) return;
    const quantityChange = newStock - selectedProduct.stock;
    const result = await adjustStock(selectedProduct.id, quantityChange, reason, null); // No se pasa nuevo costo en corrección
     if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Stock ajustado correctamente.'});
      setIsCorrectionModalOpen(false);
      await refreshData();
    }
  };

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
                    <TableHead className="text-right">COSTO UNITARIO</TableHead>
                    <TableHead className="text-right">PRECIO VENTA</TableHead>
                    <TableHead className="text-center">ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center text-destructive">
                        <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Productos</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                  ) : products.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center">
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
                        <TableCell className="text-right font-medium text-blue-600">{formatCurrency(product.costo_unitario)}</TableCell>
                        <TableCell className="text-right font-semibold">{formatCurrency(product.price)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2 justify-center">
                            <Button size="icon" variant="outline" onClick={() => handleOpenPurchaseModal(product)} title="Registrar Compra">
                              <ArrowDown className="h-4 w-4 text-green-600" />
                            </Button>
                             <Button size="icon" variant="outline" onClick={() => handleOpenCorrectionModal(product)} title="Ajustar Stock">
                              <SlidersHorizontal className="h-4 w-4 text-blue-600" />
                            </Button>
                            <Button size="icon" variant="outline" onClick={() => handleEdit(product)} title="Editar Producto">
                              <FilePenLine className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="destructive" title="Eliminar Producto">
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
            isCreating={isCreating}
           />
        </DialogContent>
      </Dialog>

      <Dialog open={isPurchaseModalOpen} onOpenChange={setIsPurchaseModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Compra / Ingreso de Stock</DialogTitle>
             <DialogDescription>
                Añada la cantidad de productos comprados. El sistema actualizará el stock total y registrará el movimiento.
            </DialogDescription>
          </DialogHeader>
          <StockAdjustmentForm
            product={selectedProduct}
            onAdjust={handlePurchase}
            onCancel={() => setIsPurchaseModalOpen(false)}
           />
        </DialogContent>
      </Dialog>

      <Dialog open={isCorrectionModalOpen} onOpenChange={setIsCorrectionModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ajuste de Inventario</DialogTitle>
             <DialogDescription>
                Corrija el stock por mermas, errores de conteo u otros motivos. Ingrese el stock final real.
            </DialogDescription>
          </DialogHeader>
          <StockCorrectionForm
            product={selectedProduct}
            onAdjust={handleCorrection}
            onCancel={() => setIsCorrectionModalOpen(false)}
           />
        </DialogContent>
      </Dialog>
    </>
  );
}
