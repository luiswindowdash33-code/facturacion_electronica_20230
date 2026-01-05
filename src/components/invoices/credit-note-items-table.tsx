

'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";

export interface CreditNoteItem {
    id: string; 
    codigo_producto: string;
    descripcion_producto: string;
    cantidad: number;
    valor_unitario: number; 
    total_linea: number;
    isCreditNoteItem: boolean;
    creditNoteOrigin: string;
    availableQuantity?: number;
    originalQuantity?: number;
    igv_type: string;
    unitPrice: number;
    motive?: string;
}

interface CreditNoteItemsTableProps {
    items: CreditNoteItem[];
    onItemDelete: (item: CreditNoteItem) => void;
}

export function CreditNoteItemsTable({ items, onItemDelete }: CreditNoteItemsTableProps) {
    
    return (
        <Table className="table-auto w-full">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[15%]">CANTIDAD</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[15%] text-right">P.UNIT</TableHead>
                    <TableHead className="w-[15%] text-right">TOTAL</TableHead>
                    <TableHead className="w-[10%] text-center">ACCIONES</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item) => {
                    const isFullyReturned = !item.isCreditNoteItem && (item.availableQuantity !== undefined && item.availableQuantity <= 0);
                    
                    const unitPriceWithTax = (item.igv_type || 'Gravado').startsWith('Gravado')
                        ? Math.abs(item.valor_unitario) * 1.18
                        : Math.abs(item.valor_unitario);

                    const totalLineWithTax = unitPriceWithTax * Math.abs(item.cantidad);

                    return (
                        <TableRow key={item.id} className={cn(item.isCreditNoteItem && "bg-red-50 hover:bg-red-100/60 data-[state=selected]:bg-red-100")}>
                            <TableCell className="py-2 text-center">
                                <Input
                                    type="number"
                                    value={item.cantidad || ''}
                                    onChange={(e) => {
                                        const newQty = parseInt(e.target.value, 10);
                                        const available = item.availableQuantity ?? 0;
                                        const updatedItem = { ...item, cantidad: Math.min(newQty, available) };
                                        // Esto es un placeholder, la lógica de actualización debe estar en el componente padre
                                    }}
                                    className="h-8 w-16 text-center"
                                    readOnly={item.isCreditNoteItem}
                                    disabled={isFullyReturned}
                                />
                            </TableCell>
                            <TableCell className="py-2">
                                <p>{item.descripcion_producto}</p>
                                {item.isCreditNoteItem && (
                                    <span className="text-xs text-red-700 block">({item.motive || 'Devuelto'} en N.C. {item.creditNoteOrigin})</span>
                                )}
                                {isFullyReturned && <Badge variant="destructive">DEVUELTO</Badge>}
                                {!item.isCreditNoteItem && !isFullyReturned && item.availableQuantity !== undefined && <span className="text-xs text-blue-600">Disponible para devolver: {item.availableQuantity}</span>}
                            </TableCell>
                            <TableCell className="py-2 text-right">S/ {unitPriceWithTax.toFixed(2)}</TableCell>
                            <TableCell className={cn("py-2 text-right font-semibold", item.isCreditNoteItem && "text-red-600")}>
                                {item.isCreditNoteItem && '-'}S/ {totalLineWithTax.toFixed(2)}
                            </TableCell>
                            <TableCell className="py-2 text-center">
                                <Button size="icon" variant="ghost" onClick={() => onItemDelete(item)} className="h-8 w-8" disabled={isFullyReturned || item.isCreditNoteItem}>
                                    <Trash2 className={cn("h-4 w-4", isFullyReturned || item.isCreditNoteItem ? "text-muted-foreground" : "text-destructive")} />
                                </Button>
                            </TableCell>
                        </TableRow>
                    )
                })}
            </TableBody>
        </Table>
    );
}

