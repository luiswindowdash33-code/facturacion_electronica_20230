
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { Textarea } from '../ui/textarea';
import type { Product } from '@/app/(app)/products/page';

interface StockCorrectionFormProps {
    product: Product | null;
    onAdjust: (newStock: number, reason: string) => void;
    onCancel: () => void;
}

export function StockCorrectionForm({ product, onAdjust, onCancel }: StockCorrectionFormProps) {
    const [newStock, setNewStock] = useState('');
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (product) {
            setNewStock(String(product.stock || ''));
            setReason('');
        }
    }, [product]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const stockValue = parseInt(newStock, 10);
        if (isNaN(stockValue) || stockValue < 0) {
            // Podríamos añadir un toast de error aquí si quisiéramos
            return;
        }
        onAdjust(stockValue, reason);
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
                        <Label htmlFor="new-stock">Nuevo Stock Final</Label>
                        <Input 
                            id="new-stock" 
                            type="number"
                            min="0"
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
                        placeholder="Ej: Ajuste por inventario anual, Merma por producto dañado..."
                        required
                    />
                </div>
                 <div className="text-sm text-muted-foreground p-3 bg-slate-100 rounded-md border">
                    El sistema calculará la diferencia (positiva o negativa) y la registrará en el Kardex.
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Realizar Ajuste</Button>
            </DialogFooter>
        </form>
    );
}
