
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
    onAdjust: (newStock: number, reason: string, newUnitCost?: number | null) => void;
    onCancel: () => void;
}

export function StockAdjustmentForm({ product, onAdjust, onCancel }: StockAdjustmentFormProps) {
    const [newStock, setNewStock] = useState('');
    const [reason, setReason] = useState('');
    const [newUnitCost, setNewUnitCost] = useState('');

    useEffect(() => {
        if (product) {
            setNewStock(String(product.stock || ''));
            setNewUnitCost(''); // Reset cost field on new product selection
            setReason(''); // Reset reason field
        }
    }, [product]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const cost = newUnitCost.trim() !== '' ? parseFloat(newUnitCost) : null;
        onAdjust(parseInt(newStock, 10), reason, cost);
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
                        <Label htmlFor="new-stock">Nuevo Stock</Label>
                        <Input 
                            id="new-stock" 
                            type="number" 
                            value={newStock}
                            onChange={(e) => setNewStock(e.target.value)} 
                            required
                        />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="reason">Motivo del Ajuste</Label>
                    <Textarea 
                        id="reason" 
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Ej: Compra según Factura F001-123, merma, inventario..."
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
                        Si está registrando una compra, ingrese aquí el nuevo costo (sin IGV) para actualizar el producto. De lo contrario, déjelo en blanco.
                    </p>
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Ajustar Stock</Button>
            </DialogFooter>
        </form>
    );
}
