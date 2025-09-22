
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, FilePenLine, Trash2, Loader2, PackageSearch, AlertTriangle, ChevronDown, SlidersHorizontal } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProductForm } from "@/components/products/product-form";
import { createProduct, updateProduct, deleteProduct, getProducts } from "./actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";
import { StockAdjustmentForm } from "@/components/products/stock-adjustment-form";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export type Product = {
  id: number;
  code: string;
  description: string;
  category: string;
  igv_type: string;
  price: number;
  costo_unitario: number | null;
  stock: number | null;
  box_units: number | null;
  box_price: number | null;
  tienda_id: number; // Aseguramos que esté en el tipo
};

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchColumn, setSearchColumn] = useState<keyof Product>('description');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if(storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    }
  }, []);

  const refreshProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await getProducts();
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

  const handleOpenAdjustment = (product: Product) => {
    setSelectedProduct(product);
    setIsAdjustmentModalOpen(true);
  }
  
  const handleSave = async (formData: Partial<Product>) => {
    let result;
    const dataWithStore = { ...formData };

    if (isCreating) {
      // Asignar tienda_id al crear. El admin debe poder elegir, pero por ahora se asigna la del usuario logueado si no es admin.
      if (currentUser?.role !== 'Administrador' && currentUser?.tienda_id) {
        dataWithStore.tienda_id = currentUser.tienda_id;
      } else if (currentUser?.role === 'Administrador' && !dataWithStore.tienda_id) {
        // En un futuro, el admin podría seleccionar la tienda desde el formulario.
        // Por ahora, si eres admin y no se especifica tienda, podría dar error si la columna es NOT NULL.
        // Asumimos que el formulario de creación para el admin tendrá un selector de tienda.
        // Si no, podríamos asignar una tienda por defecto o mostrar un error.
        // Para este fix, asumimos que el form enviará el tienda_id
      }
      result = await createProduct(dataWithStore);
    } else {
      result = await updateProduct(selectedProduct!.id, dataWithStore);
    }
    
    if (result.error) {
      toast({ variant: 'destructive', title: `Error al ${isCreating ? 'crear' : 'actualizar'}`, description: result.error });
    } else {
      toast({ title: 'Éxito', description: `Producto ${isCreating ? 'creado' : 'actualizado'} correctamente.` });
      setIsModalOpen(false);
      await refreshProducts();
    }
  };

  const handleDelete = async (id: number) => {
    const result = await deleteProduct(id);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Producto eliminado correctamente.' });
      await refreshProducts();
    }
  };

  const filteredProducts = useMemo(() => {
    setCurrentPage(1); // Reset to first page on search
    if (!searchTerm) {
      return products;
    }
    return products.filter(product => {
      const value = product[searchColumn];
      return String(value).toLowerCase().includes(searchTerm.toLowerCase());
    });
  }, [products, searchTerm, searchColumn]);

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredProducts, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);

  const formatCurrency = (amount: number) => {
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const searchColumnLabels: Record<keyof Omit<Product, 'box_units' | 'box_price' | 'costo_unitario' | 'tienda_id'>, string> = {
    description: 'Descripción',
    code: 'Código',
    category: 'Categoría',
    id: 'ID',
    igv_type: 'Afectación IGV',
    price: 'Precio',
    stock: 'Stock',
  }

  const handleSearchColumnChange = (column: keyof Product) => {
    setSearchColumn(column);
    setSearchTerm('');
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
              <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
              <p className="text-muted-foreground">Gestiona el catálogo de productos y servicios.</p>
            </div>
            <Button onClick={handleCreate}>
              <PlusCircle className="h-4 w-4 mr-2"/>
              Nuevo Producto
            </Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
               <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
                <Input 
                  placeholder="Buscar..." 
                  className="w-full sm:max-w-xs"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full sm:w-auto justify-between">
                      <span>{searchColumnLabels[searchColumn as keyof typeof searchColumnLabels]}</span>
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('description')}>Descripción</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('code')}>Código</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('category')}>Categoría</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('price')}>Precio</DropdownMenuItem>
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
                    {[10, 20, 50].map(size => (
                      <DropdownMenuItem key={size} onSelect={() => setItemsPerPage(size)}>
                        {size}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>CÓDIGO</TableHead>
                  <TableHead>DESCRIPCIÓN</TableHead>
                  <TableHead>CATEGORÍA</TableHead>
                  <TableHead>STOCK</TableHead>
                  <TableHead>PRECIO</TableHead>
                  <TableHead className="text-center">ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-48 text-center">
                      <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                      <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                    </TableCell>
                  </TableRow>
                ) : error ? (
                   <TableRow>
                    <TableCell colSpan={6} className="h-48 text-center text-destructive">
                       <div className="flex flex-col items-center gap-2">
                          <AlertTriangle className="h-8 w-8"/>
                          <p className="font-semibold">Error al Cargar Productos</p>
                          <p className="text-sm text-muted-foreground">{error}</p>
                        </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-48 text-center">
                      <div className="flex flex-col items-center gap-2">
                          <PackageSearch className="h-8 w-8 text-muted-foreground"/>
                          <p className="font-semibold">
                              {searchTerm ? "No se encontraron productos" : "No hay productos registrados"}
                          </p>
                          <p className="text-muted-foreground text-sm">
                              {searchTerm ? "Pruebe con otros criterios de búsqueda." : "Haga clic en 'Nuevo Producto' para empezar."}
                          </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProducts.map((product) => {
                    const isLowStock = product.stock !== null && product.stock <= 5;
                    return(
                    <TableRow key={product.id} className={cn(isLowStock && "bg-amber-50 hover:bg-amber-100/60")}>
                      <TableCell>{product.code}</TableCell>
                      <TableCell className="font-medium">{product.description}</TableCell>
                      <TableCell>{product.category}</TableCell>
                      <TableCell>
                        <div className={cn("flex items-center gap-2", isLowStock && "font-bold text-amber-600")}>
                          {isLowStock && <AlertTriangle className="h-4 w-4" />}
                          {product.stock ?? 'N/A'}
                        </div>
                      </TableCell>
                      <TableCell>{formatCurrency(product.price)}</TableCell>
                      <TableCell>
                        <div className="flex gap-2 justify-center">
                           <Button size="icon" variant="outline" onClick={() => handleOpenAdjustment(product)} className="text-blue-600 border-blue-600/50 hover:bg-blue-50 hover:text-blue-700">
                                <SlidersHorizontal className="h-4 w-4" />
                            </Button>
                          <Button size="icon" variant="outline" onClick={() => handleEdit(product)} className="text-green-600 border-green-600/50 hover:bg-green-50 hover:text-green-700">
                            <FilePenLine className="h-4 w-4" />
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
                  )})
                )}
              </TableBody>
            </Table>

            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-between pt-6">
                <div className="text-sm text-muted-foreground">
                  Página {currentPage} de {totalPages}
                </div>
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
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>{isCreating ? 'Nuevo Producto' : 'Editar Producto'}</DialogTitle>
            <DialogDescription>
                {isCreating ? 'Añade un nuevo producto a tu catálogo.' : 'Modifica la información del producto seleccionado.'}
            </DialogDescription>
          </DialogHeader>
          <ProductForm
            product={selectedProduct}
            onSave={handleSave}
            onCancel={() => setIsModalOpen(false)}
           />
        </DialogContent>
      </Dialog>

      <Dialog open={isAdjustmentModalOpen} onOpenChange={setIsAdjustmentModalOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Ajustar Stock</DialogTitle>
              <DialogDescription>
                Registre una entrada (compra) o salida (ajuste) de inventario para el producto seleccionado.
              </DialogDescription>
            </DialogHeader>
            <StockAdjustmentForm
                product={selectedProduct}
                onCancel={() => setIsAdjustmentModalOpen(false)}
                onSuccess={() => {
                  setIsAdjustmentModalOpen(false);
                  refreshProducts();
                }}
            />
        </DialogContent>
      </Dialog>
    </>
  );
}
