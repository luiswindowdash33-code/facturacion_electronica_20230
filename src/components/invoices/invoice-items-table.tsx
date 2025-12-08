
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
    const formatNumber = (amount: number) => {
        if (isNaN(amount)) return '0.00';
        return amount.toFixed(2);
    };

    const handleQuantityChange = (id: string, value: string) => {
        if (value === '') {
            onItemChange(id, 'quantity', 0);
        } else {
            const newQuantity = parseInt(value, 10);
            if (!isNaN(newQuantity)) {
                onItemChange(id, 'quantity', newQuantity);
            }
        }
    };

    const getUnitAbbreviation = (code?: string) => {
        if (!code) return 'UND';
        return sunatUnits.find(u => u.code === code)?.abbreviation || code;
    }


    return (
        <Table className="table-auto w-full">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-[12%]">CANTIDAD</TableHead>
                    <TableHead className="w-[10%]">U.M.</TableHead>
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
                                    value={item.quantity === 0 ? '' : item.quantity}
                                    onChange={(e) => handleQuantityChange(item.id, e.target.value)}
                                    className="h-8 w-full min-w-[70px] text-center"
                                    readOnly={item.isPackage}
                                />
                            </TableCell>
                            <TableCell className="py-1 text-center">{getUnitAbbreviation(item.unitCode)}</TableCell>
                            <TableCell className="py-1">{item.code}</TableCell>
                            <TableCell className="py-1">{item.description}</TableCell>
                            <TableCell className="py-1 text-right">
                                {formatNumber(unitPriceWithTax)}
                            </TableCell>
                            <TableCell className="py-1 text-right font-medium">{formatNumber(totalLineWithTax)}</TableCell>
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
