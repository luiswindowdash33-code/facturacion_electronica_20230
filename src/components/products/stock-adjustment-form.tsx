
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { Textarea } from '../ui/textarea';
import type { Product } from '@/app/(app)/products/page';

interface StockAdjustmentFormProps {
    product: Product | null;
    onAdjust: (newStock: number, reason: string) => void;
    onCancel: () => void;
}

export function StockAdjustmentForm({ product, onAdjust, onCancel }: StockAdjustmentFormProps) {
    const [newStock, setNewStock] = useState('');
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (product) {
            setNewStock(String(product.stock || ''));
        }
    }, [product]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onAdjust(parseInt(newStock, 10), reason);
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
                        placeholder="Ej: Inventario inicial, merma, corrección de conteo..."
                        required
                    />
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Ajustar Stock</Button>
            </DialogFooter>
        </form>
    );
}
