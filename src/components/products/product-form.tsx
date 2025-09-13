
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

interface ProductFormProps {
    product?: Product | null;
    onSave: (data: Partial<Product>) => void;
    onCancel: () => void;
}

export function ProductForm({ product, onSave, onCancel }: ProductFormProps) {
    const [formData, setFormData] = useState({
        code: '',
        description: '',
        category: '',
        igv_type: 'Gravado - Operación Onerosa',
        price: '' as number | '',
        stock: '' as number | '',
        box_units: '' as number | '',
        box_price: '' as number | '',
    });

    useEffect(() => {
        if (product) {
            setFormData({
                code: product.code || '',
                description: product.description || '',
                category: product.category || '',
                igv_type: product.igv_type || 'Gravado - Operación Onerosa',
                price: product.price ?? '',
                stock: product.stock ?? '',
                box_units: product.box_units ?? '',
                box_price: product.box_price ?? '',
            });
        } else {
             setFormData({
                code: '',
                description: '',
                category: '',
                igv_type: 'Gravado - Operación Onerosa',
                price: '',
                stock: '',
                box_units: '',
                box_price: '',
            });
        }
    }, [product]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSelectChange = (value: string) => {
        setFormData(prev => ({ ...prev, igv_type: value }));
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({
            ...formData,
            price: parseFloat(String(formData.price)) || 0,
            stock: parseInt(String(formData.stock), 10) || 0,
            box_units: formData.box_units ? parseInt(String(formData.box_units), 10) : null,
            box_price: formData.box_price ? parseFloat(String(formData.box_price)) : null,
        });
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="description">Descripción</Label>
                    <Textarea id="description" value={formData.description || ''} onChange={handleChange} required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <Input id="code" value={formData.code || ''} onChange={handleChange} required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="category">Categoría</Label>
                    <Input id="category" value={formData.category || ''} onChange={handleChange} />
                </div>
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
                <div className="space-y-2">
                    <Label htmlFor="igv_type">Afectación IGV</Label>
                     <Select value={formData.igv_type} onValueChange={handleSelectChange} required>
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
                <div className="md:col-span-2">
                  <Separator className="my-4"/>
                  <h3 className="text-lg font-medium mb-3">Gestión de Inventario</h3>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="stock">Stock Actual (unidades)</Label>
                    <Input id="stock" type="number" value={formData.stock} onChange={handleChange} required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="box_units">Unidades por Caja</Label>
                    <Input id="box_units" type="number" value={formData.box_units || ''} onChange={handleChange} placeholder="Opcional"/>
                </div>
                 <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="box_price">Precio por Caja (S/)</Label>
                    <Input id="box_price" type="number" step="0.01" value={formData.box_price || ''} onChange={handleChange} placeholder="Opcional, si se vende por caja"/>
                </div>


            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
        </form>
    );
}
