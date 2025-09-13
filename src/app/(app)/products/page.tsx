
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProductForm } from "@/components/products/product-form";
import { createProduct, updateProduct, deleteProduct } from "./actions";
import { supabaseClient } from "@/lib/supabaseClient";

export type Product = {
  id: number;
  code: string;
  description: string;
  category: string;
  igv_type: string;
  price: number;
};

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  
  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: supabaseError } = await supabaseClient
        .from('products')
        .select('*')
        .order('id', { ascending: false });
      
      if (supabaseError) {
        console.error('Supabase error:', supabaseError);
        throw new Error(`Error: ${supabaseError.message}. Revisa los permisos (RLS) de la tabla.`);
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
      await fetchProducts();
    }
  };

  const handleDelete = async (id: number) => {
    const result = await deleteProduct(id);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Producto eliminado correctamente.' });
      await fetchProducts();
    }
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
              <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
              <p className="text-muted-foreground">Gestiona el catálogo de productos y servicios.</p>
            </div>
            <Button onClick={handleCreate}>
                <PlusCircle className="h-4 w-4 mr-2"/>
                Nuevo Producto
            </Button>
          </div>
        </header>
        
        {/* The table has been removed as requested. We will rebuild it in the next step. */}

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
