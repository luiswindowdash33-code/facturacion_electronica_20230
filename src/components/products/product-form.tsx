
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import { Textarea } from '@/components/ui/textarea';
import type { Product } from '@/app/(app)/products/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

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
    });

    useEffect(() => {
        if (product) {
            setFormData({
                code: product.code || '',
                description: product.description || '',
                category: product.category || '',
                igv_type: product.igv_type || 'Gravado - Operación Onerosa',
                price: product.price ?? '',
            });
        } else {
             setFormData({
                code: '',
                description: '',
                category: '',
                igv_type: 'Gravado - Operación Onerosa',
                price: '',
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
            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
        </form>
    );
}
