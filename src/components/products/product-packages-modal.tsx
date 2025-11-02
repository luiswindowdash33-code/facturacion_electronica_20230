
'use client';

import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, PackagePlus, PlusCircle, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Product, ProductPackage } from '@/app/(app)/products/page';
import { getProductPackages, upsertProductPackage, deleteProductPackage } from '@/app/(app)/products/actions';

interface ProductPackagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product;
  onPackagesUpdate: () => void;
}

export function ProductPackagesModal({ isOpen, onClose, product, onPackagesUpdate }: ProductPackagesModalProps) {
  const { toast } = useToast();
  const [packages, setPackages] = useState<ProductPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [newPackage, setNewPackage] = useState({
    name: '',
    unit_amount: '',
    price: ''
  });

  const fetchPackages = async () => {
    setLoading(true);
    const { data, error } = await getProductPackages(product.id);
    if (error) {
      toast({ variant: 'destructive', title: 'Error', description: error });
    } else {
      setPackages(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (isOpen) {
      fetchPackages();
    }
  }, [isOpen, product.id]);

  const handleSavePackage = async () => {
    setIsSaving(true);
    const payload = {
      product_id: product.id,
      name: newPackage.name,
      unit_amount: parseInt(newPackage.unit_amount, 10),
      price: parseFloat(newPackage.price)
    };
    
    const result = await upsertProductPackage(payload);
    if(result.error) {
        toast({ variant: 'destructive', title: 'Error al Guardar', description: result.error });
    } else {
        toast({ title: 'Éxito', description: 'Paquete guardado correctamente.' });
        setShowForm(false);
        setNewPackage({ name: '', unit_amount: '', price: '' });
        await fetchPackages();
        onPackagesUpdate();
    }
    setIsSaving(false);
  };
  
  const handleDeletePackage = async (packageId: number) => {
    const result = await deleteProductPackage(packageId);
    if(result.error) {
        toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
        toast({ title: 'Éxito', description: 'Paquete eliminado.' });
        await fetchPackages();
        onPackagesUpdate();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gestionar Paquetes de Venta</DialogTitle>
          <DialogDescription>
            Añada o edite paquetes de venta como Cajas, Docenas, Millares, etc., para el producto: <strong>{product.description}</strong>
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          {loading ? (
            <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : (
            <div className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre del Paquete</TableHead>
                    <TableHead className="text-center">Unidades Base</TableHead>
                    <TableHead className="text-right">Precio del Paquete</TableHead>
                    <TableHead className="text-center">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packages.length > 0 ? (
                    packages.map(pkg => (
                      <TableRow key={pkg.id}>
                        <TableCell className="font-medium">{pkg.name}</TableCell>
                        <TableCell className="text-center">{pkg.unit_amount}</TableCell>
                        <TableCell className="text-right">S/ {pkg.price.toFixed(2)}</TableCell>
                        <TableCell className="text-center">
                          <Button variant="destructive" size="icon" onClick={() => handleDeletePackage(pkg.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="h-24 text-center">No hay paquetes definidos para este producto.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              
              {!showForm ? (
                <Button variant="outline" className="w-full" onClick={() => setShowForm(true)}>
                  <PlusCircle className="mr-2 h-4 w-4" /> Añadir Nuevo Paquete
                </Button>
              ) : (
                <div className="p-4 border rounded-lg space-y-4">
                  <h3 className="font-semibold">Nuevo Paquete</h3>
                   <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="pkg-name">Nombre</Label>
                      <Input id="pkg-name" placeholder="Ej: Caja" value={newPackage.name} onChange={e => setNewPackage(p => ({...p, name: e.target.value}))} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pkg-units">Nº Unidades</Label>
                      <Input id="pkg-units" type="number" placeholder="12" value={newPackage.unit_amount} onChange={e => setNewPackage(p => ({...p, unit_amount: e.target.value}))} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pkg-price">Precio (con IGV)</Label>
                      <Input id="pkg-price" type="number" placeholder="90.00" value={newPackage.price} onChange={e => setNewPackage(p => ({...p, price: e.target.value}))} />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setShowForm(false)}>Cancelar</Button>
                    <Button onClick={handleSavePackage} disabled={isSaving}>
                        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                        Guardar Paquete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary">Cerrar</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
