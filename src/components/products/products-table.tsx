
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { PlusCircle, FilePenLine, Trash2, Loader2, PackageSearch } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProductForm } from "@/components/products/product-form";
import { createProduct, updateProduct, deleteProduct, getProducts } from "@/app/(app)/products/actions";

export type Product = {
  id: number;
  code: string;
  description: string;
  category: string;
  igv_type: string;
  price: number;
};

interface ProductsTableProps {
  initialProducts: Product[];
}

export function ProductsTable({ initialProducts }: ProductsTableProps) {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const refreshProducts = async () => {
    const { data, error } = await getProducts();
    if (error) {
      toast({ variant: 'destructive', title: 'Error al Refrescar', description: error });
    } else {
      setProducts(data || []);
    }
  };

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
    if (!searchTerm) {
      return products;
    }
    return products.filter(product =>
      product.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (product.category && product.category.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [products, searchTerm]);

  const formatCurrency = (amount: number) => {
    return `S/ ${amount.toFixed(2)}`;
  };

  return (
    <>
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-6">
            <Input 
              placeholder="Buscar por descripción, código o categoría..." 
              className="max-w-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <Button onClick={handleCreate}>
              <PlusCircle className="h-4 w-4 mr-2"/>
              Nuevo Producto
            </Button>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>CÓDIGO</TableHead>
                  <TableHead>DESCRIPCIÓN</TableHead>
                  <TableHead>CATEGORÍA</TableHead>
                  <TableHead>AFECTACIÓN IGV</TableHead>
                  <TableHead>PRECIO</TableHead>
                  <TableHead className="text-center">ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.length === 0 ? (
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
                  filteredProducts.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell>{product.code}</TableCell>
                      <TableCell className="font-medium">{product.description}</TableCell>
                      <TableCell>{product.category}</TableCell>
                      <TableCell>{product.igv_type}</TableCell>
                      <TableCell>{formatCurrency(product.price)}</TableCell>
                      <TableCell>
                        <div className="flex gap-2 justify-center">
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
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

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
