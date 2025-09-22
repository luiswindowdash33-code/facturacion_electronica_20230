
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import { Textarea } from '@/components/ui/textarea';
import type { Product } from '@/app/(app)/products/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Separator } from '../ui/separator';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/(app)/empresas/page';
import { Alert, AlertDescription } from '../ui/alert';
import { Info } from 'lucide-react';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface ProductFormProps {
    product?: Product | null;
    onSave: (data: Partial<Product>) => void;
    onCancel: () => void;
}

export function ProductForm({ product, onSave, onCancel }: ProductFormProps) {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [allBranches, setAllBranches] = useState<Branch[]>([]);
    const [formData, setFormData] = useState({
        code: '',
        description: '',
        category: '',
        igv_type: 'Gravado - Operación Onerosa',
        price: '' as number | '',
        costo_unitario: '' as number | '',
        stock: '' as number | '',
        box_units: '' as number | '',
        box_price: '' as number | '',
        tienda_id: '' as number | string,
    });

    useEffect(() => {
        const fetchInitialData = async () => {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                const user = JSON.parse(storedUser);
                setCurrentUser(user);
                if (!product) { 
                    setFormData(prev => ({...prev, tienda_id: user.tienda_id || ''}))
                }
            }

            if(product) {
                setFormData({
                    code: product.code || '',
                    description: product.description || '',
                    category: product.category || '',
                    igv_type: product.igv_type || 'Gravado - Operación Onerosa',
                    price: product.price ?? '',
                    costo_unitario: product.costo_unitario ?? '',
                    stock: product.stock ?? '',
                    box_units: product.box_units ?? '',
                    box_price: product.box_price ?? '',
                    tienda_id: product.tienda_id?.toString() ?? '',
                });
            }

            // Fetch branches for admin user
            const { data: branchesData } = await supabaseClient.from('empresas').select('*');
            setAllBranches(branchesData || []);
        };
        fetchInitialData();
    }, [product]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSelectChange = (field: 'igv_type' | 'tienda_id', value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({
            ...formData,
            price: parseFloat(String(formData.price)) || 0,
            costo_unitario: formData.costo_unitario === '' ? null : parseFloat(String(formData.costo_unitario)),
            stock: formData.stock === '' ? null : parseInt(String(formData.stock), 10),
            box_units: formData.box_units === '' ? null : parseInt(String(formData.box_units), 10),
            box_price: formData.box_price === '' ? null : parseFloat(String(formData.box_price)),
            tienda_id: Number(formData.tienda_id)
        });
    };
    
    const isNewProduct = !product;

    return (
        <form onSubmit={handleSubmit}>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="space-y-2">
                    <Label htmlFor="description">Descripción</Label>
                    <Textarea id="description" value={formData.description || ''} onChange={handleChange} required />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="code">Código</Label>
                        <Input id="code" value={formData.code || ''} onChange={handleChange} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="category">Categoría</Label>
                        <Input id="category" value={formData.category || ''} onChange={handleChange} />
                    </div>
                </div>

                {isNewProduct && (
                    <>
                        <Separator />
                        <h3 className="text-md font-medium text-foreground">Inventario Inicial y Tienda</h3>
                        
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
                            {currentUser?.role === 'Administrador' ? (
                                 <div className="space-y-2">
                                    <Label htmlFor="tienda_id">Asignar a Tienda</Label>
                                    <Select value={String(formData.tienda_id)} onValueChange={(value) => handleSelectChange('tienda_id', value)} required>
                                        <SelectTrigger id="tienda_id">
                                            <SelectValue placeholder="Seleccionar tienda..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                 </div>
                            ) : (
                                <Alert>
                                    <Info className="h-4 w-4" />
                                    <AlertDescription>
                                        Este producto se creará en su tienda asignada: <strong>{currentUser?.empresas?.name || 'No asignada'}</strong>.
                                    </AlertDescription>
                                </Alert>
                            )}

                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="stock">Stock Inicial</Label>
                                    <Input 
                                        id="stock" 
                                        type="number" 
                                        step="1" 
                                        value={formData.stock} 
                                        onChange={handleChange} 
                                        placeholder="Ej: 50"
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="costo_unitario">Costo Unitario (S/)</Label>
                                    <Input 
                                        id="costo_unitario" 
                                        type="number" 
                                        step="0.01" 
                                        value={formData.costo_unitario} 
                                        onChange={handleChange} 
                                        placeholder="Ej: 10.50"
                                    />
                                </div>
                            </div>
                        </div>
                    </>
                )}


                <Separator />
                <h3 className="text-md font-medium text-foreground">Precios de Venta</h3>

                <div className="space-y-2">
                    <Label htmlFor="price">Precio Unitario (S/)</Label>
                    <Input 
                        id="price" 
                        type="number" 
                        step="0.01" 
                        value={formData.price} 
                        onChange={handleChange} 
                        required 
                    />
                </div>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <Label htmlFor="box_price">Precio por Caja (S/)</Label>
                        <Input 
                            id="box_price" 
                            type="number" 
                            step="0.01" 
                            value={formData.box_price} 
                            onChange={handleChange} 
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="box_units">Unidades por Caja</Label>
                        <Input 
                            id="box_units" 
                            type="number" 
                            step="1"
                            value={formData.box_units} 
                            onChange={handleChange} 
                        />
                    </div>
                </div>

                <Separator />
                <h3 className="text-md font-medium text-foreground">Configuración Tributaria</h3>

                <div className="space-y-2">
                    <Label htmlFor="igv_type">Afectación IGV</Label>
                     <Select value={formData.igv_type} onValueChange={(value) => handleSelectChange('igv_type', value)} required>
                        <SelectTrigger id="igv_type">
                            <SelectValue placeholder="Seleccionar afectación" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Gravado - Operación Onerosa">Gravado - Operación Onerosa</SelectItem>
                            <SelectItem value="Exonerado - Operación Onerosa">Exonerado - Operación Onerosa</SelectItem>
                            <SelectItem value="Inafecto - Operación Onerosa">Inafecto - Operación Onerosa</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
        </form>
    );
}
