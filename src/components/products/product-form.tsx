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
import { PackagePlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const sunatUnits = [
    { code: "NIU", description: "Unidad (Bienes)" },
    { code: "KGM", description: "Kilogramo" },
    { code: "LTR", description: "Litro" },
    { code: "GLL", "description": "Galón" },
    { code: "TNE", "description": "Tonelada" },
    { code: "MTR", "description": "Metro" },
    { code: "M2", "description": "Metro Cuadrado" },
    { code: "M3", "description": "Metro Cúbico" },
    { code: "HUR", "description": "Hora (Servicios)" },
    { code: "DAY", "description": "Día (Servicios)" },
];


interface ProductFormProps {
    product?: Product | null;
    onSave: (data: any) => void;
    onCancel: () => void;
    branches: Branch[];
    currentUser: any;
    isCreating: boolean;
    onOpenPackageManager: () => void;
}

export function ProductForm({ product, onSave, onCancel, branches, currentUser, isCreating, onOpenPackageManager }: ProductFormProps) {
    const [formData, setFormData] = useState({
        code: '',
        description: '',
        basePrice: '',
        price: '',
        costo_unitario: '',
        stock_inicial: '',
        igv_type: 'Gravado - Operación Onerosa',
        unit_code: 'NIU', // Campo para la unidad de medida
        category: '',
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
                unit_code: (product as any).unit_code || 'NIU',
                category: product.category || '',
                tienda_id: String(product.tienda_id || ''),
            });
        } else {
            // Reset for new product
             setFormData({
                code: '',
                description: '',
                basePrice: '',
                price: '',
                costo_unitario: '',
                stock_inicial: '',
                igv_type: 'Gravado - Operación Onerosa',
                unit_code: 'NIU',
                category: '',
                tienda_id: '',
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
        
        // El campo `unit_code` se mantiene en el estado del formulario pero
        // no lo enviamos al servidor, ya que la tabla no tiene esa columna.
        // Se usará en el futuro si se decide añadir la columna.
        const { basePrice, ...payload } = formData;
        
        const finalPayload = {
            ...payload,
            price: parseFloat(formData.price) || 0,
            costo_unitario: formData.costo_unitario ? parseFloat(formData.costo_unitario) : null,
            stock_inicial: isCreating ? (formData.stock_inicial ? parseInt(formData.stock_inicial, 10) : 0) : undefined,
            tienda_id: Number(finalTiendaId)
        };

        if (!isCreating) {
            delete (finalPayload as any).stock_inicial;
        }

        onSave(finalPayload);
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
                    <Label htmlFor="unit_code">Unidad de Medida (SUNAT)</Label>
                    <Select value={formData.unit_code} onValueChange={(value) => handleSelectChange('unit_code', value)}>
                        <SelectTrigger id="unit_code"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {sunatUnits.map(unit => (
                                <SelectItem key={unit.code} value={unit.code}>
                                    {unit.description} ({unit.code})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="igv_type">Tipo de Afectación IGV</Label>
                    <Select value={formData.igv_type} onValueChange={(value) => handleSelectChange('igv_type', value)}>
                        <SelectTrigger id="igv_type"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Gravado - Operación Onerosa">Gravado</SelectItem>
                            <SelectItem value="Exonerado - Operación Onerosa">Exonerado</SelectItem>
                            <SelectItem value="Inafecto - Operación Onerosa">Inafecto</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <Separator className="md:col-span-2 my-2"/>

                 <div className="space-y-2">
                    <Label htmlFor="basePrice">Precio Base (Sin IGV)</Label>
                    <Input id="basePrice" type="number" step="0.01" value={formData.basePrice} onChange={handleBasePriceChange} placeholder="0.00" required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="price">Precio Final (Con IGV)</Label>
                    <Input id="price" type="number" value={formData.price} readOnly placeholder="Se calcula solo" className="bg-muted/50 font-bold" />
                </div>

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

                 <div className="md:col-span-2">
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="w-full">
                                    <Button 
                                        type="button" 
                                        variant="default" 
                                        className={cn(
                                            "w-full bg-blue-600 hover:bg-blue-700 text-white",
                                            isCreating && "opacity-50 cursor-not-allowed"
                                        )} 
                                        onClick={onOpenPackageManager}
                                        disabled={isCreating}
                                    >
                                        <PackagePlus className="mr-2 h-4 w-4" />
                                        Gestionar Paquetes de Venta (Cajas, Millares, etc.)
                                    </Button>
                                </div>
                            </TooltipTrigger>
                            {isCreating && (
                                <TooltipContent>
                                    <p>Guarde el producto primero para poder añadirle paquetes.</p>
                                </TooltipContent>
                            )}
                        </Tooltip>
                    </TooltipProvider>
                </div>

            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar</Button>
            </DialogFooter>
        </form>
    );
}
