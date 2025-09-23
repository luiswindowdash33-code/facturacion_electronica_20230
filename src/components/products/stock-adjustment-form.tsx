
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { Textarea } from '../ui/textarea';
import type { Product } from '@/app/(app)/products/page';
import { Separator } from '../ui/separator';

interface StockAdjustmentFormProps {
    product: Product | null;
    onAdjust: (quantityChange: number, reason: string, newUnitCost?: number | null) => void;
    onCancel: () => void;
}

export function StockAdjustmentForm({ product, onAdjust, onCancel }: StockAdjustmentFormProps) {
    const [quantityChange, setQuantityChange] = useState('');
    const [reason, setReason] = useState('');
    const [newUnitCost, setNewUnitCost] = useState('');

    useEffect(() => {
        if (product) {
            setQuantityChange('');
            setNewUnitCost('');
            setReason('');
        }
    }, [product]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const cost = newUnitCost.trim() !== '' ? parseFloat(newUnitCost) : undefined;
        const quantity = parseInt(quantityChange, 10);

        if (isNaN(quantity) || quantity <= 0) {
            // Podríamos añadir un toast de error aquí si quisiéramos
            return;
        }

        onAdjust(quantity, reason, cost);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="space-y-4 py-4">
                <div className='grid grid-cols-2 gap-4'>
                    <div className="space-y-2">
                        <Label>Stock Actual</Label>
                        <Input value={product?.stock ?? '0'} readOnly className="bg-muted/50"/>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="quantity-change">Cantidad a Ingresar</Label>
                        <Input 
                            id="quantity-change" 
                            type="number"
                            min="1"
                            value={quantityChange}
                            onChange={(e) => setQuantityChange(e.target.value)} 
                            required
                        />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="reason">Motivo de la Compra/Ingreso</Label>
                    <Textarea 
                        id="reason" 
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Ej: Compra s/g Factura F001-456 de PROVEEDOR SAC"
                        required
                    />
                </div>
                <Separator />
                <div className="space-y-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <Label htmlFor="new-unit-cost">Nuevo Costo Unitario (Opcional)</Label>
                    <Input 
                        id="new-unit-cost" 
                        type="number"
                        step="0.01"
                        value={newUnitCost}
                        onChange={(e) => setNewUnitCost(e.target.value)}
                        placeholder="0.00"
                    />
                    <p className="text-xs text-muted-foreground">
                       Si el costo de compra ha cambiado, ingrese aquí el nuevo costo (sin IGV) para actualizar el producto.
                    </p>
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Registrar Ingreso</Button>
            </DialogFooter>
        </form>
    );
}
