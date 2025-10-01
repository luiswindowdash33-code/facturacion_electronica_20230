
'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, AlertTriangle, History, ArrowDown, ArrowUp, ShoppingCart, FileText, Package, CalendarIcon, Search, SlidersHorizontal, RefreshCw, Upload } from "lucide-react";
import { format, startOfDay, endOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getInventoryMovements } from './actions';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Product } from '../../products/page';
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Label } from '@/components/ui/label';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface Movement {
    id: number;
    created_at: string;
    quantity: number;
    stock_after_movement: number;
    movement_type: 'venta' | 'compra' | 'ajuste' | 'devolucion';
    related_invoice: string;
    costo_unitario_al_momento: number | null;
    products: {
        id: number;
        code: string;
        description: string;
        tienda_id: number | null;
    } | null;
}

const movementTypeConfig = {
    venta: { label: "Venta", icon: ShoppingCart, badge: "bg-red-600 text-white" },
    compra: { label: "Compra", icon: ArrowDown, badge: "bg-blue-600 text-white" },
    ajuste: { label: "Ajuste", icon: SlidersHorizontal, badge: "bg-gray-500 text-white" },
    devolucion: { label: "Devolución", icon: RefreshCw, badge: "bg-yellow-500 text-black" },
    stock_inicial_nuevo: { label: "Stock Inicial", icon: Package, badge: "bg-orange-500 text-white" },
    stock_inicial_masivo: { label: "Carga Inicial", icon: Upload, badge: "bg-green-600 text-white" },
};


export default function InventoryMovementsPage() {
    const [allMovements, setAllMovements] = useState<Movement[]>([]);
    const [filteredMovements, setFilteredMovements] = useState<Movement[]>([]);
    
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [dateRange, setDateRange] = useState<DateRange | undefined>();

    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            setCurrentUser(JSON.parse(storedUser));
        }
    }, []);

    const fetchData = React.useCallback(async () => {
        if (!currentUser) return;

        setLoading(true);
        setError(null);
        try {
            // @ts-ignore
            const movementsResult = await getInventoryMovements({});
            if (movementsResult.error) throw new Error(movementsResult.error);
            let movements = movementsResult.data || [];
            
            // Client-side filtering for user's store if not admin
            if (currentUser.role !== 'Administrador' && currentUser.tienda_id) {
                movements = movements.filter(m => m.products?.tienda_id === currentUser.tienda_id);
            }

            setAllMovements(movements);
            setFilteredMovements(movements);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, [currentUser]);

    useEffect(() => {
        if(currentUser) {
            fetchData();
        }
    }, [currentUser, fetchData]);

    const handleFilter = () => {
        let movements = [...allMovements];
        
        // Filter by Date Range
        if (dateRange?.from) {
            const startDate = startOfDay(dateRange.from);
            const endDate = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);

            movements = movements.filter(m => {
                const movementDate = new Date(m.created_at);
                return movementDate >= startDate && movementDate <= endDate;
            });
        }
        
        // Filter by Search Term
        if (searchTerm) {
            movements = movements.filter(m => 
                m.products?.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                m.products?.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (m.related_invoice && m.related_invoice.toLowerCase().includes(searchTerm.toLowerCase()))
            );
        }

        setFilteredMovements(movements);
    };
    
    const formatDate = (dateString: string | null) => {
        if (!dateString) return 'N/A';
        return format(new Date(dateString), 'dd/MM/yyyy HH:mm:ss');
    };

    const formatCurrency = (amount: number | null) => {
        if (amount === null || amount === undefined) return 'S/ 0.00';
        return `S/ ${amount.toFixed(2)}`;
    };

    const getMovementConfig = (movement: Movement) => {
        if (movement.movement_type === 'ajuste') {
            if (movement.related_invoice.includes('Stock Inicial (Producto Nuevo)')) {
                return movementTypeConfig.stock_inicial_nuevo;
            }
            if (movement.related_invoice.includes('Carga masiva inicial')) {
                return movementTypeConfig.stock_inicial_masivo;
            }
        }
        return movementTypeConfig[movement.movement_type] || movementTypeConfig.ajuste;
    }

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Inventario</BreadcrumbPage></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Movimientos (Kardex)</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Movimientos (Kardex)</h1>
                <p className="text-muted-foreground">Historial de todas las entradas y salidas de stock.</p>
            </header>

            <Card className="bg-slate-900">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <div className="flex-1 w-full space-y-2">
                           <Label className="text-white">Buscar</Label>
                            <Input 
                                placeholder="Buscar por producto, código o documento..."
                                className="w-full bg-slate-800 border-slate-700 text-white placeholder:text-slate-400"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                         <div className="flex-1 w-full space-y-2">
                            <Label htmlFor="date" className="text-white">Rango de Fechas</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                <Button
                                    id="date"
                                    variant={"outline"}
                                    className={cn(
                                    "w-full justify-start text-left font-normal bg-slate-800 border-slate-700 text-white hover:bg-slate-700 hover:text-white",
                                    !dateRange && "text-slate-400"
                                    )}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {dateRange?.from ? (
                                    dateRange.to ? (
                                        <>
                                        {format(dateRange.from, "dd/MM/y")} - {format(dateRange.to, "dd/MM/y")}
                                        </>
                                    ) : (
                                        format(dateRange.from, "dd/MM/y")
                                    )
                                    ) : (
                                    <span>Seleccionar rango</span>
                                    )}
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={dateRange?.from}
                                    selected={dateRange}
                                    onSelect={setDateRange}
                                    locale={es}
                                    numberOfMonths={2}
                                />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <Button className="w-full md:w-auto" onClick={handleFilter}>
                          <Search className="mr-2 h-4 w-4" />
                          Filtrar
                        </Button>
                    </div>
                </CardContent>
            </Card>

             <Card>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-blue-600 hover:bg-blue-700">
                                    <TableHead className="text-white">Fecha y Hora</TableHead>
                                    <TableHead className="text-white">Producto</TableHead>
                                    <TableHead className="text-white">Tipo</TableHead>
                                    <TableHead className="text-white">Documento/Razón</TableHead>
                                    <TableHead className="text-center text-white">Cantidad</TableHead>
                                    <TableHead className="text-right text-white">Costo Unitario</TableHead>
                                    <TableHead className="text-center text-white">Stock Final</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-48 text-center">
                                            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                                            <p className="mt-2 text-muted-foreground">Cargando movimientos...</p>
                                        </TableCell>
                                    </TableRow>
                                ) : error ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-48 text-center text-destructive">
                                            <div className="flex flex-col items-center gap-2">
                                                <AlertTriangle className="h-8 w-8"/>
                                                <p className="font-semibold">Error al Cargar Movimientos</p>
                                                <p className="text-sm text-muted-foreground">{error}</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : filteredMovements.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-48 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <History className="h-8 w-8 text-muted-foreground"/>
                                                <p className="font-semibold">No se encontraron movimientos</p>
                                                <p className="text-muted-foreground text-sm">
                                                    {searchTerm || dateRange ? "Pruebe con otros filtros." : "Aún no se han registrado movimientos de stock."}
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredMovements.map((movement, index) => {
                                        const config = getMovementConfig(movement);
                                        const isOutgoing = movement.movement_type === 'venta' || (movement.movement_type === 'ajuste' && movement.quantity < 0);
                                        const displayQuantity = Math.abs(movement.quantity);
                                        const sign = isOutgoing ? '-' : '+';
                                        
                                        return (
                                            <TableRow key={movement.id} className={cn(index % 2 !== 0 && 'bg-slate-50')}>
                                                <TableCell>{formatDate(movement.created_at)}</TableCell>
                                                <TableCell>
                                                    <div className="font-medium">{movement.products?.description || 'N/A'}</div>
                                                    <div className="text-xs text-muted-foreground">{movement.products?.code || ''}</div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="default" className={cn("font-semibold border-transparent", config.badge)}>
                                                        <config.icon className="h-3 w-3 mr-1.5" />
                                                        {config.label}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>{movement.related_invoice}</TableCell>
                                                <TableCell className={cn("text-center font-mono", isOutgoing ? "text-red-500" : "text-green-500")}>
                                                  <div className={cn("font-bold text-lg")}>{sign}{displayQuantity}</div>
                                                </TableCell>
                                                <TableCell className="text-right font-mono">{formatCurrency(movement.costo_unitario_al_momento)}</TableCell>
                                                <TableCell className="text-center font-medium text-lg">{movement.stock_after_movement}</TableCell>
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
