'use client';

import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "../ui/button";
import { Trash2 } from "lucide-react";
import { sunatUnits } from "@/lib/constants";

export interface InvoiceItem {
    id: string;
    code: string;
    description: string;
    quantity: number;
    unitPrice: number; // WITHOUT IGV
    igv_type: string;
    isPackage?: boolean;
    unitCode?: string;
}

interface InvoiceItemsTableProps {
    items: InvoiceItem[];
    onItemChange: (id: string, field: keyof Omit<InvoiceItem, 'totalWithTax'>, value: any) => void;
    onItemDelete: (id: string) => void;
}

export function InvoiceItemsTable({ items, onItemChange, onItemDelete }: InvoiceItemsTableProps) {
    const formatCurrency = (amount: number) => `S/ ${amount.toFixed(2)}`;

    const handleQuantityChange = (id: string, value: string) => {
        const newQuantity = parseInt(value, 10);
        // Si el valor está vacío o no es un número válido, se trata como 0 para evitar errores de NaN.
        onItemChange(id, 'quantity', isNaN(newQuantity) ? 0 : newQuantity);
    };

    const getUnitDescription = (code?: string) => {
        if (!code) return 'NIU';
        return sunatUnits.find(u => u.code === code)?.description || code;
    }


    return (
        <Table className="table-auto w-full">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[12%]">CANTIDAD</TableHead>
                    <TableHead className="w-[10%]">UM</TableHead>
                    <TableHead className="w-[15%]">CÓDIGO</TableHead>
                    <TableHead>DESCRIPCIÓN</TableHead>
                    <TableHead className="w-[15%] text-right">P.UNIT</TableHead>
                    <TableHead className="w-[12%] text-right">TOTAL</TableHead>
                    <TableHead className="w-[10%] text-center">ACCIONES</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item) => {
                    const isGravado = item.igv_type.startsWith('Gravado');
                    const totalLineWithTax = isGravado 
                        ? item.quantity * item.unitPrice * 1.18 
                        : item.quantity * item.unitPrice;
                    
                    const unitPriceWithTax = isGravado
                        ? item.unitPrice * 1.18
                        : item.unitPrice;

                    return (
                        <TableRow key={item.id}>
                            <TableCell className="py-1">
                                <Input
                                    type="number"
                                    value={item.quantity}
                                    onChange={(e) => handleQuantityChange(item.id, e.target.value)}
                                    className="h-8 w-full min-w-[70px] text-center"
                                    readOnly={item.isPackage}
                                />
                            </TableCell>
                            <TableCell className="py-1 text-center">{getUnitDescription(item.unitCode)}</TableCell>
                            <TableCell className="py-1">{item.code}</TableCell>
                            <TableCell className="py-1">{item.description}</TableCell>
                            <TableCell className="py-1 text-right">
                                {formatCurrency(unitPriceWithTax)}
                            </TableCell>
                            <TableCell className="py-1 text-right font-medium">{formatCurrency(totalLineWithTax)}</TableCell>
                            <TableCell className="py-1 text-center">
                                <Button size="icon" variant="destructive" onClick={() => onItemDelete(item.id)} className="h-8 w-8">
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
}
