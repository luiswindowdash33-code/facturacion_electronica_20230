

'use client';

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, FilePenLine, Trash2, Loader2, PackageSearch, AlertTriangle, SlidersHorizontal, Upload, ArrowDown, ChevronDown, ArrowUpDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createManualProduct, updateProduct, deleteProduct, getBranchesForForm, ProductPayload, adjustStock, getProductByCode } from "./actions";
import { getProducts } from "./queries";
import { ProductForm } from "@/components/products/product-form";
import { StockAdjustmentForm } from "@/components/products/stock-adjustment-form";
import { StockCorrectionForm } from "@/components/products/stock-correction-form";
import type { Branch } from "../empresas/sucursales/page";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ProductPackagesModal } from "@/components/products/product-packages-modal";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";


const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export type ProductPackage = {
  id: number;
  product_id: number;
  name: string;
  unit_amount: number;
  price: number;
};

export type Product = {
  id: number;
  code: string;
  description: string;
  price: number;
  costo_unitario: number | null;
  stock: number | null;
  igv_type: string;
  unit_cod: string;
  category: string | null;
  tienda_id: number | null;
  url_imagen: string | null;
  empresas: {
    id: number;
    name: string;
  } | null;
  product_packages: ProductPackage[];
};

type SortKey = 'stock' | 'costo_unitario' | 'price';
type SortDirection = 'asc' | 'desc';

const BRANCH_COLORS = [
  "bg-blue-600",
  "bg-green-600",
  "bg-purple-600",
  "bg-orange-600",
  "bg-pink-600",
  "bg-teal-600",
  "bg-indigo-600",
];

export default function ProductsPage() {
  const { toast } = useToast();
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [isPackagesModalOpen, setIsPackagesModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [searchColumn, setSearchColumn] = useState<keyof Pick<Product, 'code' | 'description' | 'category'>>('description');

  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>(null);
  
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);


  const searchColumnLabels: Record<keyof Pick<Product, 'code' | 'description' | 'category' | 'empresas'>, string> = {
    code: 'Código',
    description: 'Descripción',
    category: 'Categoría',
    empresas: 'Tienda'
  };


  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        setCurrentUser(JSON.parse(storedUser));
    }
  }, []);

  const refreshData = async (showLoadingIndicator = true) => {
    if (showLoadingIndicator) {
      setLoading(true);
    }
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
      if (showLoadingIndicator) {
        setLoading(false);
      }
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

  const handleOpenPurchaseModal = (product: Product) => {
    setSelectedProduct(product);
    setIsPurchaseModalOpen(true);
  };

  const handleOpenCorrectionModal = (product: Product) => {
    setSelectedProduct(product);
    setIsCorrectionModalOpen(true);
  };

  const handleOpenPackagesModal = (product: Product) => {
    setSelectedProduct(product);
    setIsPackagesModalOpen(true);
  };

  const handleSave = async (formData: ProductPayload, isCreatingFlag?: boolean): Promise<boolean> => {
    const isActuallyCreating = isCreatingFlag ?? isCreating;

    if (isActuallyCreating) {
        const { url_imagen, ...productDataForCreation } = formData;
        const createResult = await createManualProduct(productDataForCreation);

        if (createResult.error) {
            toast({ variant: 'destructive', title: 'Error al crear', description: createResult.error });
            return false;
        }

        // Si hay una imagen, buscar el ID y actualizar.
        if (url_imagen && formData.code && formData.tienda_id) {
            try {
                // Pequeña espera para asegurar que la base de datos se replique si es necesario
                await new Promise(resolve => setTimeout(resolve, 500)); 
                
                const findResult = await getProductByCode(formData.code, formData.tienda_id);
                if (findResult.data?.id) {
                    await updateProduct(findResult.data.id, { url_imagen });
                } else {
                     toast({ variant: 'destructive', title: 'Advertencia', description: `Producto creado, pero no se pudo encontrar para guardar la imagen. Error: ${findResult.error}`});
                }
            } catch (e: any) {
                toast({ variant: 'destructive', title: 'Advertencia', description: `Producto creado, pero hubo un error al guardar la imagen: ${e.message}`});
            }
        }
    } else { // Actualizando
        const result = await updateProduct(selectedProduct!.id, formData);
        if (result.error) {
          toast({ variant: 'destructive', title: 'Error al actualizar', description: result.error });
          return false;
        }
    }

    toast({ title: 'Éxito', description: `Producto ${isActuallyCreating ? 'creado' : 'actualizado'} correctamente.` });
    
    // Solo cerrar el modal si se está actualizando. Si se crea, se mantiene abierto para más productos.
    if (!isActuallyCreating) {
      setIsModalOpen(false);
      setSelectedProduct(null);
    }
    await refreshData(false); // No mostrar el spinner de carga de página completa
    return true;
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

  const handleSort = (key: SortKey) => {
    let direction: SortDirection = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };


  const processedProducts = useMemo(() => {
    setCurrentPage(1);
    let filtered = [...allProducts];

    if (currentUser?.role !== 'Administrador') {
      filtered = filtered.filter(p => p.tienda_id === currentUser.tienda_id);
    }
    
    if (searchTerm) {
      filtered = filtered.filter(product => {
        if (searchColumn === 'empresas') {
          return product.empresas?.name.toLowerCase().includes(searchTerm.toLowerCase());
        }
        const value = product[searchColumn as keyof Product];
        return String(value).toLowerCase().includes(searchTerm.toLowerCase());
      });
    }
    
    if (sortConfig !== null) {
      filtered.sort((a, b) => {
        const aValue = a[sortConfig.key] ?? -Infinity;
        const bValue = b[sortConfig.key] ?? -Infinity;
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [allProducts, currentUser, searchTerm, searchColumn, sortConfig]);

  const totalPages = Math.ceil(processedProducts.length / itemsPerPage);

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return processedProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [processedProducts, currentPage, itemsPerPage]);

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
                <BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Catálogo de Productos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex flex-col md:flex-row items-start justify-between mt-4 gap-4">
            <div className="w-full">
              <h1 className="text-3xl font-bold tracking-tight">Catálogo de Productos</h1>
              <p className="text-muted-foreground">Gestiona todos tus productos, precios y stock.</p>
            </div>
            <div className="flex gap-2 w-full md:w-auto">
                <Button variant="outline" asChild className="w-full">
                  <Link href="/app/products/bulk-load">
                    <Upload className="h-4 w-4 mr-2"/>
                    Carga Masiva
                  </Link>
                </Button>
                <Button onClick={handleCreate} className="w-full">
                    <PlusCircle className="h-4 w-4 mr-2"/>
                    Nuevo Producto
                </Button>
            </div>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
              <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
                <Input 
                    placeholder={`Buscar por ${searchColumnLabels[searchColumn as keyof typeof searchColumnLabels]}...`}
                    className="w-full sm:max-w-xs"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full sm:w-auto justify-between">
                      <span>Buscar en: {searchColumnLabels[searchColumn as keyof typeof searchColumnLabels]}</span>
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => setSearchColumn('description')}>Descripción</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSearchColumn('code')}>Código</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSearchColumn('category')}>Categoría</DropdownMenuItem>
                    {currentUser?.role === 'Administrador' && <DropdownMenuItem onSelect={() => setSearchColumn('empresas' as any)}>Tienda</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <span className="text-sm text-muted-foreground">Mostrar:</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      {itemsPerPage} <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    {[10, 20, 50, 100].map(size => (
                      <DropdownMenuItem key={size} onSelect={() => setItemsPerPage(size)}>
                        {size}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-900 hover:bg-slate-800">
                    <TableHead className="text-white w-16 text-xs"></TableHead>
                    <TableHead className="text-white w-[100px] text-xs">CÓDIGO</TableHead>
                    <TableHead className="text-white text-xs">DESCRIPCIÓN</TableHead>
                    <TableHead className="text-white w-[150px] text-xs">CATEGORÍA</TableHead>
                    <TableHead className="text-white w-[120px] text-center text-xs">TIENDA</TableHead>
                    <TableHead className="w-[100px]">
                      <Button variant="ghost" onClick={() => handleSort('stock')} className="text-white hover:bg-slate-700 p-2 h-auto w-full justify-center text-xs">
                        STOCK <ArrowUpDown className="ml-2 h-3 w-3"/>
                      </Button>
                    </TableHead>
                    <TableHead className="w-[120px]">
                      <Button variant="ghost" onClick={() => handleSort('costo_unitario')} className="text-white hover:bg-slate-700 p-2 h-auto w-full justify-end text-xs">
                        COST. UNIT. <ArrowUpDown className="ml-2 h-3 w-3"/>
                      </Button>
                    </TableHead>
                     <TableHead className="w-[120px]">
                      <Button variant="ghost" onClick={() => handleSort('price')} className="text-white hover:bg-slate-700 p-2 h-auto w-full justify-end text-xs">
                        P. VENTA <ArrowUpDown className="ml-2 h-3 w-3"/>
                      </Button>
                    </TableHead>
                    <TableHead className="text-center text-white w-[220px] text-xs">ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-48 text-center text-destructive">
                        <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Productos</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedProducts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-48 text-center">
                         <div className="flex flex-col items-center gap-2">
                            <PackageSearch className="h-8 w-8 text-muted-foreground"/>
                            <p className="font-semibold">{searchTerm ? 'No se encontraron productos' : 'No hay productos registrados'}</p>
                            <p className="text-muted-foreground text-sm">{searchTerm ? 'Pruebe con otros criterios de búsqueda.' : "Haga clic en 'Nuevo Producto' para empezar."}</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedProducts.map((product) => {
                      const branchColor = product.tienda_id
                        ? BRANCH_COLORS[(product.tienda_id - 1) % BRANCH_COLORS.length]
                        : "bg-gray-400";
                      
                      return (
                        <TableRow key={product.id}>
                          <TableCell className="w-16 p-1">
                            <div className="w-12 h-12 rounded-md bg-muted flex items-center justify-center overflow-hidden">
                              {product.url_imagen ? (
                                <Image src={product.url_imagen} alt={product.description} width={48} height={48} className="object-cover w-full h-full" />
                              ) : (
                                <PackageSearch className="h-6 w-6 text-muted-foreground" />
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="w-[100px]">{product.code}</TableCell>
                          <TableCell className="font-medium">{product.description}</TableCell>
                          <TableCell className="w-[150px]">{product.category || '-'}</TableCell>
                          <TableCell className="w-[120px] text-center">
                            {product.empresas?.name ? (
                              <Badge className={cn("text-white border-transparent", branchColor)}>{product.empresas.name}</Badge>
                            ) : (
                              <Badge variant="destructive">Sin Asignar</Badge>
                            )}
                          </TableCell>
                          <TableCell className="w-[100px] text-center font-bold text-sm">{product.stock ?? 0}</TableCell>
                          <TableCell className="w-[120px] text-right font-medium text-blue-600">{formatCurrency(product.costo_unitario)}</TableCell>
                          <TableCell className="w-[120px] text-right font-semibold">{formatCurrency(product.price)}</TableCell>
                          <TableCell className="w-[220px]">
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
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
            {!loading && processedProducts.length > 0 && (
              <div className="flex items-center justify-between pt-6">
                <div className="text-sm text-muted-foreground">
                  Página {currentPage} de {totalPages}. (Total: {processedProducts.length} productos)
                </div>
                {totalPages > 1 && (
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious 
                          href="#"
                          onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }}
                          className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }}
                          className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{isCreating ? 'Nuevo Producto' : 'Editar Producto'}</DialogTitle>
            <DialogDescription>
                {isCreating ? 'Añade un nuevo producto y su stock inicial.' : 'Modifica la información del producto seleccionado.'}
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
            onOpenPackageManager={() => {
              if (selectedProduct) {
                handleOpenPackagesModal(selectedProduct);
              }
            }}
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
      
      {selectedProduct && (
        <ProductPackagesModal
            isOpen={isPackagesModalOpen}
            onClose={() => setIsPackagesModalOpen(false)}
            product={selectedProduct}
            onPackagesUpdate={() => refreshData(false)}
        />
      )}
    </>
  );
}
