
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
    devolucion_cantidad: number;
    valor_unitario: number; 
    total_linea: number; // Este es el total SIN IGV
    isCreditNoteItem: boolean;
    creditNoteOrigin: string;
    availableQuantity?: number;
    originalQuantity?: number;
    igv_type: string; // Añadido para consistencia
}

interface CreditNoteItemsTableProps {
    items: CreditNoteItem[];
    onItemChange: (id: string, field: keyof CreditNoteItem, value: any) => void;
    onItemDelete: (id: string) => void;
}

export function CreditNoteItemsTable({ items, onItemChange, onItemDelete }: CreditNoteItemsTableProps) {
    
    const handleQuantityChange = (id: string, value: string) => {
        if (value === '') {
            onItemChange(id, 'devolucion_cantidad', 0);
        } else {
            const newQuantity = parseInt(value, 10);
            if (!isNaN(newQuantity) && newQuantity >= 0) {
                onItemChange(id, 'devolucion_cantidad', newQuantity);
            }
        }
    };

    return (
        <Table className="table-auto w-full">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[12%]">CANT. A DEVOLVER</TableHead>
                    <TableHead className="w-[15%]">CÓDIGO</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[15%] text-right">P.UNIT</TableHead>
                    <TableHead className="w-[12%] text-right">TOTAL</TableHead>
                    <TableHead className="w-[10%] text-center">ACCIONES</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item) => {
                    const igvType = item.igv_type || 'Gravado - Operación Onerosa';
                    const isGravado = igvType.startsWith('Gravado');
                    const unitPriceWithTax = isGravado ? item.valor_unitario * 1.18 : item.valor_unitario;
                    const totalLineWithTax = item.devolucion_cantidad * unitPriceWithTax;
                    const isFullyReturned = !item.isCreditNoteItem && item.availableQuantity === 0;
                    
                    return (
                        <TableRow key={item.id} className={cn(item.isCreditNoteItem && "bg-red-50 hover:bg-red-100/60 data-[state=selected]:bg-red-100")}>
                            <TableCell className="py-1">
                                <Input
                                    type="number"
                                    value={item.devolucion_cantidad}
                                    onChange={(e) => {
                                        const value = e.target.value;
                                        const numericValue = parseInt(value, 10);
                                        if (value === '' || (!isNaN(numericValue) && numericValue >=0) ) {
                                           if (item.availableQuantity !== undefined && numericValue > item.availableQuantity) {
                                                handleQuantityChange(item.id, String(item.availableQuantity));
                                            } else {
                                                handleQuantityChange(item.id, value);
                                            }
                                        }
                                    }}
                                    className={cn("h-8 w-full min-w-[70px] text-center", item.isCreditNoteItem && "font-semibold text-red-600")}
                                    readOnly={item.isCreditNoteItem || isFullyReturned}
                                />
                            </TableCell>
                            <TableCell className="py-1">{item.codigo_producto}</TableCell>
                            <TableCell className="py-1">
                                <p>{item.descripcion_producto}</p>
                                {item.isCreditNoteItem ? (
                                    <span className="text-xs text-red-700 block">(Devolución en N.C. {item.creditNoteOrigin})</span>
                                ) : (
                                    <span className="text-xs text-muted-foreground block">
                                        Cant. Original: {item.originalQuantity} | Disp: {item.availableQuantity}
                                    </span>
                                )}
                                {isFullyReturned && <Badge variant="destructive" className="ml-2">DEVUELTO</Badge>}
                            </TableCell>
                            <TableCell className="py-1 text-right">
                                <Input
                                    type="text"
                                    readOnly
                                    value={unitPriceWithTax.toFixed(2)}
                                    className="h-8 w-full min-w-[80px] text-right bg-muted/50"
                                />
                            </TableCell>
                            <TableCell className={cn("py-1 text-right font-semibold", item.isCreditNoteItem && "text-red-600")}>S/ {totalLineWithTax.toFixed(2)}</TableCell>
                            <TableCell className="py-1 text-center">
                                {!item.isCreditNoteItem && (
                                     <Button size="icon" variant="destructive" onClick={() => onItemDelete(item.id)} className="h-8 w-8" disabled={isFullyReturned}>
                                        <Trash2 className="h-4 w-4" />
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
