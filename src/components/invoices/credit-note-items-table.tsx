
'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { Trash2 } from "lucide-react";

export interface CreditNoteItem {
    codigo_producto: string;
    descripcion_producto: string;
    cantidad: number;
    valor_unitario: number; 
    total_linea: number; // Este es el total SIN IGV
}

interface CreditNoteItemsTableProps {
    items: CreditNoteItem[];
    onItemChange: (id: string, field: keyof CreditNoteItem, value: any) => void;
    onItemDelete: (id: string) => void;
}

export function CreditNoteItemsTable({ items, onItemChange, onItemDelete }: CreditNoteItemsTableProps) {
    return (
        <Table className="table-auto w-full">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[12%]">CANTIDAD</TableHead>
                    <TableHead className="w-[15%]">CÓDIGO</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[15%] text-right">P.UNIT</TableHead>
                    <TableHead className="w-[12%] text-right">TOTAL</TableHead>
                    <TableHead className="w-[10%] text-center">ACCIONES</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item) => (
                    <TableRow key={item.codigo_producto}>
                        <TableCell className="py-1">
                            <Input
                                type="number"
                                readOnly
                                value={item.cantidad}
                                className="h-8 w-full min-w-[70px] bg-muted/50 text-center"
                            />
                        </TableCell>
                        <TableCell className="py-1">{item.codigo_producto}</TableCell>
                        <TableCell className="py-1">{item.descripcion_producto}</TableCell>
                        <TableCell className="py-1 text-right">
                             <Input
                                type="text"
                                readOnly
                                value={typeof item.valor_unitario === 'number' ? item.valor_unitario.toFixed(2) : item.valor_unitario}
                                className="h-8 w-full min-w-[80px] text-right bg-muted/50"
                            />
                        </TableCell>
                        {/* El total que se muestra es el valor de venta CON IGV */}
                        <TableCell className="py-1 text-right">S/ {(Number(item.total_linea) * 1.18).toFixed(2)}</TableCell>
                        <TableCell className="py-1 text-center">
                            <Button size="icon" variant="destructive" onClick={() => onItemDelete(item.codigo_producto)} className="h-8 w-8">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
