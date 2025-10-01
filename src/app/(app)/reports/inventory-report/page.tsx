
'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, AlertTriangle, Warehouse, DollarSign, Search } from "lucide-react";
import { getInventoryReport } from './actions';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface InventoryProduct {
    code: string;
    description: string;
    stock: number | null;
    costo_unitario: number | null;
    tienda_id: number | null;
}

export default function InventoryReportPage() {
    const [allProducts, setAllProducts] = useState<InventoryProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [currentUser, setCurrentUser] = useState<any>(null);

    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            setCurrentUser(JSON.parse(storedUser));
        }

        const fetchData = async () => {
            setLoading(true);
            setError(null);
            try {
                const result = await getInventoryReport();
                if (result.error) throw new Error(result.error);
                // @ts-ignore
                setAllProducts(result.data || []);
            } catch (e: any) {
                setError(e.message);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const products = useMemo(() => {
        if (loading || !currentUser) return [];
        if (currentUser.role === 'Administrador') {
            return allProducts;
        }
        return allProducts.filter(p => p.tienda_id === currentUser.tienda_id);
    }, [allProducts, currentUser, loading]);

    const filteredProducts = useMemo(() => {
        if (!searchTerm) return products;
        return products.filter(p => 
            p.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
            p.code.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [products, searchTerm]);

    const formatCurrency = (amount: number | null | undefined) => {
        if (amount === null || amount === undefined) return 'S/ 0.00';
        return `S/ ${amount.toFixed(2)}`;
    };

    const totalInventoryValue = useMemo(() => {
        return filteredProducts.reduce((total, product) => {
            const stock = product.stock || 0;
            const cost = product.costo_unitario || 0;
            return total + (stock * cost);
        }, 0);
    }, [filteredProducts]);

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Inventario</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reporte Valorizado</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Inventario Valorizado</h1>
                <p className="text-muted-foreground">Consulta el stock actual y el valor total de tu mercadería.</p>
            </header>
            
            <Card className="bg-slate-900">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <div className="flex-1 w-full space-y-2">
                           <Label className="text-white">Buscar Producto</Label>
                            <div className="relative">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    placeholder="Buscar por producto o código..."
                                    className="w-full bg-slate-800 border-slate-700 text-white placeholder:text-slate-400 pl-8"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-blue-600 hover:bg-blue-700">
                                    <TableHead className="text-white">CÓDIGO</TableHead>
                                    <TableHead className="text-white">DESCRIPCIÓN</TableHead>
                                    <TableHead className="text-center text-white">STOCK ACTUAL</TableHead>
                                    <TableHead className="text-right text-white">COSTO UNITARIO</TableHead>
                                    <TableHead className="text-right text-white">VALOR TOTAL</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-64 text-center">
                                            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                                            <p className="mt-2 text-muted-foreground">Cargando inventario...</p>
                                        </TableCell>
                                    </TableRow>
                                ) : error ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-64 text-center text-destructive">
                                            <div className="flex flex-col items-center gap-2">
                                                <AlertTriangle className="h-8 w-8"/>
                                                <p className="font-semibold">Error al Cargar el Reporte</p>
                                                <p className="text-sm text-muted-foreground">{error}</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : filteredProducts.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-64 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <Warehouse className="h-10 w-10 text-muted-foreground"/>
                                                <p className="font-semibold">No se encontraron productos</p>
                                                <p className="text-muted-foreground text-sm">
                                                    {searchTerm ? "Pruebe con otro término de búsqueda." : "No hay productos registrados para mostrar."}
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredProducts.map((product, index) => {
                                        const stock = product.stock || 0;
                                        const cost = product.costo_unitario || 0;
                                        const totalValue = stock * cost;
                                        return (
                                            <TableRow key={product.code} className={cn(index % 2 !== 0 && 'bg-slate-50')}>
                                                <TableCell>{product.code}</TableCell>
                                                <TableCell className="font-medium">{product.description}</TableCell>
                                                <TableCell className="text-center">{stock}</TableCell>
                                                <TableCell className="text-right">{formatCurrency(cost)}</TableCell>
                                                <TableCell className="text-right font-semibold">{formatCurrency(totalValue)}</TableCell>
                                            </TableRow>
                                        )
                                    })
                                )}
                            </TableBody>
                             {!loading && !error && products.length > 0 && (
                                <TableFooter>
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-right font-bold text-lg">VALOR TOTAL DE INVENTARIO</TableCell>
                                        <TableCell className="text-right font-bold text-lg text-primary">{formatCurrency(totalInventoryValue)}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            )}
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
