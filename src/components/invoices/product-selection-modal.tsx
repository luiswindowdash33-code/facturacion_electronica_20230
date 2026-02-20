
'use client';

import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, PackageSearch } from 'lucide-react';
import { getProducts } from '@/app/app/products/queries';
import type { Product, ProductPackage } from '@/app/app/products/page';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';

interface ProductSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductSelect: (product: Product, type: 'unit' | ProductPackage | 'box') => void;
  tiendaId?: number; // Nueva prop para filtrar por tienda
}

interface ProductWithBoxPrice extends Product {
    box_units: number | null;
    box_price: number | null;
}

export function ProductSelectionModal({ isOpen, onClose, onProductSelect, tiendaId }: ProductSelectionModalProps) {
  const { toast } = useToast();
  const [products, setProducts] = useState<ProductWithBoxPrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ProductWithBoxPrice | null>(null);

  useEffect(() => {
    if (isOpen) {
      const fetchProducts = async () => {
        setLoading(true);
        setSelectedProduct(null);
        setSearchTerm('');
        try {
          // Usamos el tiendaId pasado por prop para filtrar desde el servidor
          const result = await getProducts(tiendaId);
          if (result.error) throw new Error(result.error);
          setProducts((result.data as ProductWithBoxPrice[]) || []);
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Error', description: `No se pudieron cargar los productos: ${error.message}` });
        } finally {
          setLoading(false);
        }
      };
      fetchProducts();
    }
  }, [isOpen, toast, tiendaId]);

  const filteredProducts = useMemo(() => {
    if (!searchTerm) return products;
    return products.filter(p =>
      p.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.code.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [products, searchTerm]);

  const maxPackages = useMemo(() => {
    if (filteredProducts.length === 0) return 0;
    return Math.max(...filteredProducts.map(p => p.product_packages.length));
  }, [filteredProducts]);

  const formatCurrency = (amount: number | null) => {
    if (amount === null || amount === undefined) return '-';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle>Seleccionar Producto</DialogTitle>
          <DialogDescription>
            Busque un producto y selecciónelo por unidad o por cualquiera de sus paquetes de venta definidos.
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 pb-4">
          <Input
            placeholder="Buscar por nombre o código..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full">
            <div className="px-6">
              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground">
                    <PackageSearch className="h-10 w-10 mb-4" />
                    <p className="font-semibold">No se encontraron productos</p>
                    <p className="text-sm">Pruebe con otros términos de búsqueda.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-muted z-10">
                        <TableRow>
                          <TableHead className="min-w-[250px]">Descripción</TableHead>
                          <TableHead className="w-24 text-center">Stock</TableHead>
                          <TableHead className="w-28 text-right">P. Unitario</TableHead>
                          <TableHead className="w-28 text-right">Precio 2</TableHead>
                          {Array.from({ length: maxPackages }).map((_, i) => (
                              <TableHead key={i} className="w-28 text-right">Precio {i + 3}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredProducts.map((product) => (
                          <TableRow 
                            key={product.id} 
                            onClick={() => setSelectedProduct(product)}
                            className={cn("cursor-pointer transition-colors", selectedProduct?.id === product.id && "bg-primary/20 hover:bg-primary/30")}
                          >
                            <TableCell className="font-medium">{product.description}</TableCell>
                            <TableCell className="text-center">{product.stock ?? '-'}</TableCell>
                            <TableCell className="text-right">{formatCurrency(product.price)}</TableCell>
                            <TableCell className="text-right">{formatCurrency(product.box_price)}</TableCell>
                            {Array.from({ length: maxPackages }).map((_, i) => (
                                <TableCell key={i} className="text-right">
                                    {product.product_packages[i] ? formatCurrency(product.product_packages[i].price) : '-'}
                                </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
        <div className="p-6 border-t bg-background flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            {selectedProduct ? (
                <>
                    <div className="text-center md:text-left">
                        <p className="font-bold">{selectedProduct.description}</p>
                        <p className="text-sm text-muted-foreground">
                            Stock: <span className="text-lg font-bold text-amber-600">{selectedProduct.stock ?? '-'}</span>
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                        <Button onClick={() => onProductSelect(selectedProduct, 'unit')} className="w-full">
                            Añadir Unidad ({formatCurrency(selectedProduct.price)})
                        </Button>
                        {selectedProduct.box_price && (
                             <Button 
                                variant="outline"
                                className="w-full"
                                onClick={() => onProductSelect(selectedProduct, 'box')}
                            >
                                Añadir P2 ({formatCurrency(selectedProduct.box_price)})
                            </Button>
                        )}
                        {selectedProduct.product_packages.map((pkg, i) => (
                            <Button 
                                key={pkg.id}
                                variant="secondary"
                                className="bg-slate-900 text-white hover:bg-slate-700 w-full"
                                onClick={() => onProductSelect(selectedProduct, pkg)}
                            >
                                Añadir P{i + 3} ({formatCurrency(pkg.price)})
                            </Button>
                        ))}
                    </div>
                </>
            ) : (
                <div className="w-full text-center text-muted-foreground">Seleccione un producto de la lista para añadirlo.</div>
            )}
        </div>
        <DialogFooter className="p-4 border-t">
          <Button onClick={onClose} className="w-full">Finalizar Selección</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
