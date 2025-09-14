
'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { Trash2 } from "lucide-react";

export interface InvoiceItem {
    id: string;
    code: string;
    description: string;
    quantity: number;
    unitPrice: number; // Este es el valor unitario SIN IGV
    total: number; // Este es el total SIN IGV (quantity * unitPrice)
}

interface InvoiceItemsTableProps {
    items: InvoiceItem[];
    onItemChange: (id: string, field: keyof InvoiceItem, value: any) => void;
    onItemDelete: (id: string) => void;
}

export function InvoiceItemsTable({ items, onItemChange, onItemDelete }: InvoiceItemsTableProps) {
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
                    <TableRow key={item.id}>
                        <TableCell className="py-1">
                            <Input
                                type="number"
                                value={item.quantity}
                                onChange={(e) => onItemChange(item.id, 'quantity', parseInt(e.target.value))}
                                className="h-8 w-full min-w-[70px] text-center"
                            />
                        </TableCell>
                        <TableCell className="py-1">{item.code}</TableCell>
                        <TableCell className="py-1">{item.description}</TableCell>
                        <TableCell className="py-1 text-right">
                             {/* El P.UNIT que se muestra al usuario es CON IGV */}
                             S/ {(item.unitPrice * 1.18).toFixed(2)}
                        </TableCell>
                        {/* El total que se muestra es el valor de venta CON IGV */}
                        <TableCell className="py-1 text-right">S/ {((item.unitPrice * 1.18) * item.quantity).toFixed(2)}</TableCell>
                        <TableCell className="py-1 text-center">
                            <Button size="icon" variant="destructive" onClick={() => onItemDelete(item.id)} className="h-8 w-8">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
