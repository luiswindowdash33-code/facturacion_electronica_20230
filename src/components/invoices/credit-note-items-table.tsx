
'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";

export interface CreditNoteItem {
    id: string; // <-- Campo único
    codigo_producto: string;
    descripcion_producto: string;
    cantidad: number;
    valor_unitario: number; 
    total_linea: number; // Este es el total SIN IGV
    isCreditNoteItem: boolean;
    creditNoteOrigin: string;
    availableQuantity?: number;
    originalQuantity?: number;
    igv_type: string; // Añadido para consistencia
    unitPrice: number;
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
                    <TableHead className="w-[12%]">CANT. ORIGINAL</TableHead>
                    <TableHead className="w-[12%]">CANT. DISPONIBLE</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[15%] text-right">P.UNIT</TableHead>
                    <TableHead className="w-[12%] text-right">TOTAL</TableHead>
                    <TableHead className="w-[10%] text-center">ACCIONES</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item) => {
                    const isFullyReturned = !item.isCreditNoteItem && (item.availableQuantity === undefined || item.availableQuantity <= 0);
                    
                    return (
                        <TableRow key={item.id} className={cn(item.isCreditNoteItem && "bg-red-50 hover:bg-red-100/60 data-[state=selected]:bg-red-100")}>
                            <TableCell className="py-2 text-center">{item.originalQuantity || item.cantidad}</TableCell>
                            <TableCell className="py-2 text-center font-bold">{item.availableQuantity ?? '-'}</TableCell>
                            <TableCell className="py-2">
                                <p>{item.descripcion_producto}</p>
                                {item.isCreditNoteItem && (
                                    <span className="text-xs text-red-700 block">(Devolución en N.C. {item.creditNoteOrigin})</span>
                                )}
                            </TableCell>
                            <TableCell className="py-2 text-right">S/ {item.valor_unitario.toFixed(2)}</TableCell>
                            <TableCell className={cn("py-2 text-right font-semibold", item.isCreditNoteItem && "text-red-600")}>
                                {item.isCreditNoteItem && '-'}S/ {item.total_linea.toFixed(2)}
                            </TableCell>
                            <TableCell className="py-2 text-center">
                                {!item.isCreditNoteItem && (
                                     <Button size="icon" variant="ghost" onClick={() => onItemDelete(item)} className="h-8 w-8" disabled={isFullyReturned}>
                                        <Trash2 className={cn("h-4 w-4", isFullyReturned ? "text-muted-foreground" : "text-destructive")} />
                                    </Button>
                                )}
                            </TableCell>
                        </TableRow>
                    )
                })}
            </TableBody>
        </Table>
    );
}
