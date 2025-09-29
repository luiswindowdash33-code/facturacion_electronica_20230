
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Separator } from '../ui/separator';
import type { Product } from '@/app/(app)/products/page';
import type { Branch } from '@/app/(app)/empresas/page';

interface ProductFormProps {
    product?: Product | null;
    onSave: (data: any) => void;
    onCancel: () => void;
    branches: Branch[];
    currentUser: any;
    isCreating: boolean;
}

export function ProductForm({ product, onSave, onCancel, branches, currentUser, isCreating }: ProductFormProps) {
    const [formData, setFormData] = useState({
        code: '',
        description: '',
        basePrice: '', // <-- NUEVO: Este es el precio SIN IGV (costo + ganancia)
        price: '', // Este es el precio FINAL CON IGV que se guardará
        costo_unitario: '',
        stock_inicial: '',
        igv_type: 'Gravado - Operación Onerosa',
        category: '',
        box_units: '',
        box_price: '',
        tienda_id: '',
    });

    useEffect(() => {
        if (product) {
            const basePrice = product.price ? (product.price / 1.18).toFixed(4) : '';
            setFormData({
                code: product.code || '',
                description: product.description || '',
                basePrice: basePrice,
                price: String(product.price || ''),
                costo_unitario: String(product.costo_unitario || ''),
                stock_inicial: '',
                igv_type: product.igv_type || 'Gravado - Operación Onerosa',
                category: product.category || '',
                box_units: String(product.box_units || ''),
                box_price: String(product.box_price || ''),
                tienda_id: String(product.tienda_id || ''),
            });
        }
    }, [product]);

    const handleBasePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const basePriceValue = e.target.value;
        setFormData(prev => {
            const finalPrice = basePriceValue ? (parseFloat(basePriceValue) * 1.18).toFixed(2) : '';
            return {
                ...prev,
                basePrice: basePriceValue,
                price: finalPrice
            };
        });
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };
    
    const handleSelectChange = (id: keyof typeof formData, value: string) => {
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const finalTiendaId = currentUser?.role === 'Administrador' 
            ? formData.tienda_id 
            : String(currentUser?.tienda_id || '');

        if (!finalTiendaId) {
            alert('Error: La tienda no está asignada. Contacte al administrador.');
            return;
        }

        const payload = {
            ...formData,
            price: parseFloat(formData.price) || 0,
            costo_unitario: formData.costo_unitario ? parseFloat(formData.costo_unitario) : 0,
            stock_inicial: isCreating ? (formData.stock_inicial ? parseInt(formData.stock_inicial, 10) : 0) : undefined,
            box_units: formData.box_units ? parseInt(formData.box_units, 10) : 0,
            box_price: formData.box_price ? parseFloat(formData.box_price) : 0,
            tienda_id: Number(finalTiendaId)
        };
        
        delete (payload as any).basePrice;
        if (!isCreating) {
            delete (payload as any).stock_inicial;
        }

        onSave(payload);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 py-4 max-h-[70vh] overflow-y-auto px-1">
                
                {currentUser?.role === 'Administrador' && (
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="tienda_id">Tienda</Label>
                        <Select 
                            value={formData.tienda_id} 
                            onValueChange={(value) => handleSelectChange('tienda_id', value)} 
                            required
                        >
                            <SelectTrigger id="tienda_id">
                                <SelectValue placeholder="Seleccionar tienda..." />
                            </SelectTrigger>
                            <SelectContent>
                                {branches.map(branch => (
                                    <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}

                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <Input id="code" value={formData.code} onChange={handleChange} placeholder="Código del producto" required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="category">Categoría</Label>
                    <Input id="category" value={formData.category} onChange={handleChange} placeholder="Ej: Bebidas, Abarrotes" />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="description">Descripción</Label>
                    <Input id="description" value={formData.description} onChange={handleChange} placeholder="Nombre del producto" required />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="basePrice">Precio Base (Sin IGV)</Label>
                    <Input id="basePrice" type="number" step="0.01" value={formData.basePrice} onChange={handleBasePriceChange} placeholder="0.00" required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="price">Precio Final (Con IGV)</Label>
                    <Input id="price" type="number" value={formData.price} readOnly placeholder="Se calcula solo" className="bg-muted/50 font-bold" />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="igv_type">Tipo de Afectación IGV</Label>
                    <Select value={formData.igv_type} onValueChange={(value) => handleSelectChange('igv_type', value)}>
                        <SelectTrigger id="igv_type">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Gravado - Operación Onerosa">Gravado</SelectItem>
                            <SelectItem value="Exonerado - Operación Onerosa">Exonerado</SelectItem>
                            <SelectItem value="Inafecto - Operación Onerosa">Inafecto</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                
                <Separator className="md:col-span-2 my-2"/>

                {isCreating ? (
                    <>
                        <div className="space-y-2">
                            <Label htmlFor="costo_unitario">Costo Unitario (sin IGV)</Label>
                            <Input id="costo_unitario" type="number" step="0.01" value={formData.costo_unitario} onChange={handleChange} placeholder="0.00" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="stock_inicial">Stock Inicial</Label>
                            <Input id="stock_inicial" type="number" value={formData.stock_inicial} onChange={handleChange} placeholder="0" />
                        </div>
                    </>
                ) : (
                    <>
                        <div className="space-y-2">
                            <Label htmlFor="costo_unitario">Costo Unitario (sin IGV)</Label>
                            <Input id="costo_unitario" type="number" step="0.01" value={formData.costo_unitario} onChange={handleChange} placeholder="0.00" />
                        </div>
                        <div className="space-y-2">
                            <p className="text-sm font-medium text-muted-foreground mt-6">El stock se modifica a través de compras o ajustes.</p>
                        </div>
                    </>
                )}


                 <Separator className="md:col-span-2 my-2"/>

                 <div className="space-y-2">
                    <Label htmlFor="box_price">Precio por Caja (con IGV)</Label>
                    <Input id="box_price" type="number" step="0.01" value={formData.box_price} onChange={handleChange} placeholder="0.00" />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="box_units">Unidades por Caja</Label>
                    <Input id="box_units" type="number" value={formData.box_units} onChange={handleChange} placeholder="0" />
                </div>

            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar</Button>
            </DialogFooter>
        </form>
    );
}
