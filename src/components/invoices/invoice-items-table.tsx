
'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { FilePenLine, Trash2 } from "lucide-react";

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
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[100px]">CANTIDAD</TableHead>
                    <TableHead className="w-[100px]">CÓDIGO</TableHead>
                    <TableHead className="w-[300px]">DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[110px]">P.UNIT</TableHead>
                    <TableHead className="w-[110px]">TOTAL</TableHead>
                    <TableHead className="w-[100px]">ACCIONES</TableHead>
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
                                className="w-20 h-8"
                            />
                        </TableCell>
                        <TableCell className="py-1">{item.code}</TableCell>
                        <TableCell className="py-1">{item.description}</TableCell>
                        <TableCell className="py-1">
                             <Input
                                type="number"
                                step="0.01"
                                value={typeof item.unitPrice === 'number' ? item.unitPrice.toFixed(2) : item.unitPrice}
                                onChange={(e) => onItemChange(item.id, 'unitPrice', parseFloat(e.target.value))}
                                className="w-24 h-8"
                            />
                        </TableCell>
                        {/* El total que se muestra es el valor de venta CON IGV */}
                        <TableCell className="py-1">{(item.total * 1.18).toFixed(2)}</TableCell>
                        <TableCell className="py-1">
                            <div className="flex gap-2">
                                <Button size="icon" className="bg-green-500 hover:bg-green-600 h-8 w-8">
                                    <FilePenLine className="h-4 w-4" />
                                </Button>
                                <Button size="icon" variant="destructive" onClick={() => onItemDelete(item.id)} className="h-8 w-8">
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
