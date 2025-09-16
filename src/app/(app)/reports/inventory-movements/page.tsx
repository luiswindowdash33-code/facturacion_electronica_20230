
'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, AlertTriangle, History, ArrowDown, ArrowUp, ShoppingCart, FileText, Package, ChevronDown } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getInventoryMovements, getProductsForFilter } from './actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Product } from '../../products/page';

interface Movement {
    id: number;
    created_at: string;
    quantity: number;
    stock_after_movement: number;
    movement_type: 'venta' | 'compra' | 'ajuste' | 'devolucion';
    related_invoice: string;
    products: {
        id: number;
        code: string;
        description: string;
    } | null;
}

const movementTypeConfig = {
    venta: { label: "Venta", icon: ShoppingCart, color: "text-red-500", badge: "bg-red-100 text-red-800" },
    compra: { label: "Compra", icon: ArrowDown, color: "text-green-500", badge: "bg-green-100 text-green-800" },
    ajuste: { label: "Ajuste", icon: Package, color: "text-blue-500", badge: "bg-blue-100 text-blue-800" },
    devolucion: { label: "Devolución", icon: ArrowUp, color: "text-yellow-500", badge: "bg-yellow-100 text-yellow-800" },
}


export default function InventoryMovementsPage() {
    const [movements, setMovements] = useState<Movement[]>([]);
    const [products, setProducts] = useState<Pick<Product, 'id' | 'description' | 'code'>[]>([]);
    
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const [movementsResult, productsResult] = await Promise.all([
                getInventoryMovements({}),
                getProductsForFilter()
            ]);

            if (movementsResult.error) throw new Error(movementsResult.error);
            setMovements(movementsResult.data || []);
            
            if (productsResult.error) throw new Error(productsResult.error);
            setProducts(productsResult.data || []);

        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const filteredMovements = useMemo(() => {
        return movements.filter(m => {
            const productMatch = selectedProduct ? m.products?.id === selectedProduct.id : true;
            const searchMatch = searchTerm ? 
                m.products?.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                m.products?.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                m.related_invoice.toLowerCase().includes(searchTerm.toLowerCase())
                : true;
            return productMatch && searchMatch;
        });
    }, [movements, selectedProduct, searchTerm]);

    const handleProductFilterChange = (product: Product | null) => {
        setSelectedProduct(product);
    }
    
    const formatDate = (dateString: string | null) => {
        if (!dateString) return 'N/A';
        return format(new Date(dateString), 'dd/MM/yyyy HH:mm:ss');
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbLink href="/reports">Inventario</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Movimientos (Kardex)</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Movimientos (Kardex)</h1>
                <p className="text-muted-foreground">Historial de todas las entradas y salidas de stock.</p>
            </header>

            <Card>
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
                        <Input 
                            placeholder="Buscar por producto, código o documento..."
                            className="w-full md:max-w-sm"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="w-full md:w-auto min-w-[200px] justify-between">
                                    <span>{selectedProduct ? selectedProduct.description : 'Todos los productos'}</span>
                                    <ChevronDown className="ml-2 h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent className="w-[--radix-dropdown-menu-trigger-width]" align="end">
                                <DropdownMenuItem onSelect={() => handleProductFilterChange(null)}>Todos los productos</DropdownMenuItem>
                                {products.map(p => (
                                    <DropdownMenuItem key={p.id} onSelect={() => handleProductFilterChange(p as Product)}>
                                        {p.description}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha y Hora</TableHead>
                                    <TableHead>Producto</TableHead>
                                    <TableHead>Tipo</TableHead>
                                    <TableHead>Documento/Razón</TableHead>
                                    <TableHead className="text-center">Cantidad</TableHead>
                                    <TableHead className="text-center">Stock Resultante</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-48 text-center">
                                            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                                            <p className="mt-2 text-muted-foreground">Cargando movimientos...</p>
                                        </TableCell>
                                    </TableRow>
                                ) : error ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-48 text-center text-destructive">
                                            <div className="flex flex-col items-center gap-2">
                                                <AlertTriangle className="h-8 w-8"/>
                                                <p className="font-semibold">Error al Cargar Movimientos</p>
                                                <p className="text-sm text-muted-foreground">{error}</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : filteredMovements.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-48 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <History className="h-8 w-8 text-muted-foreground"/>
                                                <p className="font-semibold">No se encontraron movimientos</p>
                                                <p className="text-muted-foreground text-sm">
                                                    {selectedProduct || searchTerm ? "Pruebe con otros filtros." : "Aún no se han registrado movimientos de stock."}
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredMovements.map((movement) => {
                                        const config = movementTypeConfig[movement.movement_type] || { label: movement.movement_type, icon: FileText, color: "text-gray-500", badge: "bg-gray-100" };
                                        const isOutgoing = movement.quantity < 0;
                                        return (
                                            <TableRow key={movement.id}>
                                                <TableCell>{formatDate(movement.created_at)}</TableCell>
                                                <TableCell>
                                                    <div className="font-medium">{movement.products?.description || 'N/A'}</div>
                                                    <div className="text-xs text-muted-foreground">{movement.products?.code || ''}</div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className={cn("font-normal", config.badge)}>
                                                        <config.icon className={cn("h-3 w-3 mr-1.5", config.color)} />
                                                        {config.label}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>{movement.related_invoice}</TableCell>
                                                <TableCell className={cn("text-center font-bold", isOutgoing ? "text-red-600" : "text-green-600")}>
                                                    {movement.quantity}
                                                </TableCell>
                                                <TableCell className="text-center font-medium">{movement.stock_after_movement}</TableCell>
                                            </TableRow>
                                        )
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
