
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { FilePenLine, Loader2, PlusCircle, Trash2, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProductForm } from "@/components/products/product-form";
import { getProducts, createProduct, updateProduct, deleteProduct } from "./actions";

export type Product = {
  id: number;
  code: string;
  description: string;
  category: string;
  igv_type: string;
  price: number;
};

const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
};

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getProducts();
      if (result.error) throw new Error(result.error);
      setProducts(result.data || []);
    } catch (e: any) {
      setError(e.message);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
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
  
  const handleSave = async (formData: Partial<Product>) => {
    const action = isCreating ? createProduct : (data: any) => updateProduct(selectedProduct!.id, data);
    const result = await action(formData);
    
    if (result.error) {
      toast({ variant: 'destructive', title: `Error al ${isCreating ? 'crear' : 'actualizar'}`, description: result.error });
    } else {
      toast({ title: 'Éxito', description: `Producto ${isCreating ? 'creado' : 'actualizado'} correctamente.` });
      setIsModalOpen(false);
      await fetchProducts(); // Espera a que los productos se recarguen
    }
  };

  const handleDelete = async (id: number) => {
    const result = await deleteProduct(id);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Producto eliminado correctamente.' });
      await fetchProducts(); // Espera a que los productos se recarguen
    }
  };

  const filteredProducts = useMemo(() => {
    if (!searchTerm) return products;
    const lowercasedTerm = searchTerm.toLowerCase();
    return products.filter(product =>
      (product.code && product.code.toLowerCase().includes(lowercasedTerm)) ||
      (product.description && product.description.toLowerCase().includes(lowercasedTerm)) ||
      (product.category && product.category.toLowerCase().includes(lowercasedTerm))
    );
  }, [products, searchTerm]);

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
           <CardHeader>
             <div className="flex items-center justify-between">
              <Input 
                placeholder="Buscar por código, descripción o categoría..." 
                className="max-w-md"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                  <TableHeader>
                      <TableRow>
                      <TableHead>CÓDIGO</TableHead>
                      <TableHead>DESCRIPCIÓN</TableHead>
                      <TableHead>CATEGORÍA</TableHead>
                      <TableHead>AFECTACIÓN IGV</TableHead>
                      <TableHead className="text-right">PRECIO</TableHead>
                      <TableHead className="text-center">ACCIONES</TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                      {loading ? (
                          <TableRow>
                              <TableCell colSpan={6} className="h-64 text-center">
                                  <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
                                  <p className="mt-2 text-muted-foreground">Cargando productos...</p>
                              </TableCell>
                          </TableRow>
                      ) : error ? (
                           <TableRow>
                              <TableCell colSpan={6} className="h-64 text-center text-destructive">
                                  <AlertTriangle className="h-12 w-12 mx-auto mb-4" />
                                  <h2 className="text-xl font-semibold">Error al Cargar Productos</h2>
                                  <p className="text-muted-foreground mt-2 max-w-md mx-auto">{error}</p>
                                  <Button onClick={fetchProducts} className="mt-6">Volver a intentar</Button>
                              </TableCell>
                          </TableRow>
                      ) : filteredProducts.length === 0 ? (
                           <TableRow>
                              <TableCell colSpan={6} className="h-64 text-center">
                                  <h2 className="text-2xl font-semibold">
                                    {searchTerm ? 'No se encontraron productos' : 'No hay productos registrados'}
                                  </h2>
                                  <p className="text-muted-foreground mt-2">
                                    {searchTerm ? 'Intenta con otra búsqueda.' : 'Haz clic en "Nuevo Producto" para agregar el primero.'}
                                  </p>
                              </TableCell>
                          </TableRow>
                      ) : (
                          filteredProducts.map((product) => (
                          <TableRow key={product.id}>
                              <TableCell className="font-medium">{product.code}</TableCell>
                              <TableCell>{product.description}</TableCell>
                              <TableCell>{product.category}</TableCell>
                              <TableCell>{product.igv_type}</TableCell>
                              <TableCell className="text-right">{formatCurrency(product.price)}</TableCell>
                              <TableCell>
                              <div className="flex gap-2 justify-center">
                                  <Button size="icon" variant="outline" onClick={() => handleEdit(product)}>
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
                                      <AlertDialogTitle>¿Estás seguro?</AlertDialogTitle>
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
    </>
  );
}
