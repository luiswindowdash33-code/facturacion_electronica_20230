
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "@/components/ui/dialog";
import type { Product } from '@/app/(app)/products/page';
import { Textarea } from '../ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { adjustStock } from '@/app/(app)/products/actions';
import { Loader2 } from 'lucide-react';

interface StockAdjustmentFormProps {
    product: Product | null;
    onCancel: () => void;
    onSuccess: () => void;
}

export function StockAdjustmentForm({ product, onCancel, onSuccess }: StockAdjustmentFormProps) {
    const { toast } = useToast();
    const [quantity, setQuantity] = useState('');
    const [movementType, setMovementType] = useState<'compra' | 'ajuste'>('compra');
    const [reason, setReason] = useState('');
    const [newCost, setNewCost] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!product || !quantity || !movementType) {
            toast({ variant: 'destructive', title: 'Error', description: 'Por favor, complete todos los campos requeridos.' });
            return;
        }

        let numericQuantity = parseInt(quantity, 10);
        if (isNaN(numericQuantity) || numericQuantity === 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'La cantidad debe ser un número diferente de cero.' });
            return;
        }

        if (movementType === 'compra' && numericQuantity < 0) {
            numericQuantity = Math.abs(numericQuantity);
        }

        const numericCost = newCost ? parseFloat(newCost) : null;
        if (newCost && (isNaN(numericCost) || numericCost < 0)) {
            toast({ variant: 'destructive', title: 'Error', description: 'El costo debe ser un número positivo.' });
            return;
        }

        setIsSubmitting(true);
        const result = await adjustStock(product.id, numericQuantity, movementType, reason, numericCost);
        setIsSubmitting(false);

        if (result.error) {
            toast({ variant: 'destructive', title: 'Error al ajustar stock', description: result.error });
        } else {
            toast({ title: 'Éxito', description: 'El stock se ha actualizado correctamente.' });
            onSuccess();
        }
    };
    
    if (!product) return null;

    return (
        <form onSubmit={handleSubmit}>
            <div className="space-y-4 py-4">
                <div className="space-y-1">
                    <h4 className="font-medium text-lg">{product.description}</h4>
                    <p className="text-sm text-muted-foreground">
                        Stock actual: <span className="font-bold text-primary">{product.stock ?? 'N/A'}</span> unidades
                    </p>
                </div>
                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="movementType">Tipo de Movimiento</Label>
                        <Select value={movementType} onValueChange={(v: 'compra' | 'ajuste') => setMovementType(v)}>
                            <SelectTrigger id="movementType">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="compra">Compra (Entrada)</SelectItem>
                                <SelectItem value="ajuste">Ajuste (Entrada/Salida)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="quantity">Cantidad</Label>
                        <Input 
                            id="quantity" 
                            type="number"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            placeholder={movementType === 'compra' ? 'Ej: 50' : 'Ej: 50 o -10'}
                            required
                        />
                    </div>
                 </div>

                {movementType === 'compra' && (
                    <div className="space-y-2">
                        <Label htmlFor="newCost">Nuevo Costo Unitario (S/) (Opcional)</Label>
                        <Input 
                            id="newCost" 
                            type="number"
                            step="0.01"
                            value={newCost}
                            onChange={(e) => setNewCost(e.target.value)}
                            placeholder={`Costo actual: S/ ${product.costo_unitario?.toFixed(2) ?? '0.00'}`}
                        />
                    </div>
                )}

                <div className="space-y-2">
                    <Label htmlFor="reason">Razón / Motivo (Opcional)</Label>
                    <Textarea 
                        id="reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={movementType === 'compra' ? 'Ej: Compra a proveedor FarmaCorp' : 'Ej: Merma por producto dañado'}
                    />
                </div>
            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>Cancelar</Button>
                <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                    Guardar Ajuste
                </Button>
            </DialogFooter>
        </form>
    );
}
