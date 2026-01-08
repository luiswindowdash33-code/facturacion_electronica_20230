
'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Loader2, AlertTriangle, History, ArrowDown, ShoppingCart, SlidersHorizontal, RefreshCw, Upload, Package, CalendarIcon, Search, Store, FileMinus, FileDown } from "lucide-react";
import { format, endOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getInventoryMovements } from './actions';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Label } from '@/components/ui/label';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/app/empresas/sucursales/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface Movement {
    id: number;
    created_at: string;
    quantity: number;
    stock_after_movement: number;
    movement_type: 'venta' | 'compra' | 'ajuste' | 'devolucion'; // Se añade 'devolucion'
    related_invoice: string | null;
    costo_unitario_al_momento: number | null;
    products: {
        id: number;
        code: string;
        description: string;
        tienda_id: number | null;
    } | null;
    is_anulacion?: boolean;
}

const movementTypeConfig: { [key: string]: { label: string, icon: React.ElementType, badge: string } } = {
    venta: { label: "Venta", icon: ShoppingCart, badge: "bg-red-600 text-white" },
    compra: { label: "Compra", icon: ArrowDown, badge: "bg-blue-600 text-white" },
    ajuste: { label: "Ajuste Manual", icon: SlidersHorizontal, badge: "bg-gray-500 text-white" },
    anulacion: { label: "Anulación", icon: RefreshCw, badge: "bg-indigo-600 text-white" },
    devolucion: { label: "Devolución", icon: FileMinus, badge: "bg-yellow-500 text-black" },
    stock_inicial: { label: "Stock Inicial", icon: Package, badge: "bg-teal-600 text-white" },
    carga_masiva: { label: "Carga Masiva", icon: Upload, badge: "bg-green-600 text-white" },
};


export default function InventoryMovementsPage() {
    const [allMovements, setAllMovements] = useState<Movement[]>([]);
    
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [searched, setSearched] = useState(false);

    const [searchTerm, setSearchTerm] = useState('');
    const [dateRange, setDateRange] = useState<DateRange | undefined>();
    const [branches, setBranches] = useState<Branch[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>('all');

    useEffect(() => {
        async function loadInitialData() {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                const user = JSON.parse(storedUser);
                setCurrentUser(user);
                if (user.role === 'Colaborador' && user.tienda_id) {
                    setSelectedBranchId(user.tienda_id.toString());
                }
            }
            if (JSON.parse(storedUser || '{}').role === 'Administrador') {
                const { data, error } = await supabaseClient.from('empresas').select('*');
                if (error) {
                    setError("No se pudieron cargar las tiendas para el filtro.");
                } else {
                    setBranches(data || []);
                }
            }
        }
        loadInitialData();
    }, []);

    const fetchData = React.useCallback(async (filters: { dateRange?: DateRange, searchTerm?: string, branchId?: string }) => {
        if (!currentUser) return;
        setSearched(true);
        setLoading(true);
        setError(null);
        try {
            const movementsResult = await getInventoryMovements({ dateRange: filters.dateRange });
            if (movementsResult.error) throw new Error(movementsResult.error);
            let movements = movementsResult.data || [];
            
            const branchIdNum = filters.branchId === 'all' ? undefined : Number(filters.branchId);

            if (branchIdNum) {
                movements = movements.filter(m => m.products?.tienda_id === branchIdNum);
            }

            if (filters.searchTerm) {
                 movements = movements.filter(m => 
                    m.products?.description.toLowerCase().includes(filters.searchTerm!.toLowerCase()) ||
                    m.products?.code.toLowerCase().includes(filters.searchTerm!.toLowerCase()) ||
                    (m.related_invoice && m.related_invoice.toLowerCase().includes(filters.searchTerm!.toLowerCase()))
                );
            }

            setAllMovements(movements);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, [currentUser]);
    
    const handleFilter = () => {
        const branchIdToFetch = currentUser.role === 'Administrador' ? selectedBranchId : currentUser.tienda_id.toString();
        fetchData({ dateRange, searchTerm, branchId: branchIdToFetch });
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
        // Orden de prioridad para una lógica clara
        if (movement.is_anulacion) {
            return movementTypeConfig.anulacion;
        }
        if (movement.movement_type === 'devolucion') {
            return movementTypeConfig.devolucion;
        }
        if (movement.movement_type === 'venta') {
            return movementTypeConfig.venta;
        }

        const reason = movement.related_invoice?.toLowerCase() || '';
        
        if (reason.includes('stock inicial')) {
            return movementTypeConfig.stock_inicial;
        }
        if (reason.includes('carga masiva')) {
            return movementTypeConfig.carga_masiva;
        }
        if (movement.movement_type === 'ajuste') {
             return movementTypeConfig.ajuste;
        }
        
        // Si no es ninguno de los anteriores y la cantidad es positiva, es una compra/ingreso.
        if (movement.quantity > 0) {
          return movementTypeConfig.compra;
        }

        // Caso por defecto para cualquier otra cosa (aunque no debería ocurrir)
        return movementTypeConfig.ajuste;
    }

    const handleExportExcel = () => {
        if (allMovements.length === 0) return;
    
        const dataToExport = allMovements.map(movement => {
            const config = getMovementConfig(movement);
            return {
                "Fecha y Hora": formatDate(movement.created_at),
                "Producto": movement.products?.description || 'N/A',
                "Código": movement.products?.code || 'N/A',
                "Tipo de Movimiento": config.label,
                "Documento/Razón": movement.related_invoice,
                "Cantidad": movement.quantity,
                "Costo Unitario": movement.costo_unitario_al_momento || 0,
                "Stock Final": movement.stock_after_movement,
            };
        });
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Movimientos de Inventario");
        
        // Ajustar anchos de columna
        worksheet['!cols'] = [
            { wch: 20 }, { wch: 40 }, { wch: 15 }, { wch: 20 }, 
            { wch: 25 }, { wch: 10 }, { wch: 15 }, { wch: 12 }
        ];

        XLSX.writeFile(workbook, `Reporte_Kardex_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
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
                        {currentUser?.role === 'Administrador' && (
                            <div className="flex-1 w-full space-y-2">
                                <Label className="text-white flex items-center gap-2"><Store className="h-4 w-4"/> Tienda</Label>
                                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                                    <SelectTrigger className="bg-slate-800 border-slate-700 text-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Todas las tiendas</SelectItem>
                                        {branches.map(branch => (
                                            <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="flex w-full md:w-auto gap-2">
                            <Button className="flex-1" onClick={handleFilter}>
                                <Search className="mr-2 h-4 w-4" />
                                Filtrar
                            </Button>
                            <Button variant="secondary" className="flex-1" onClick={handleExportExcel} disabled={allMovements.length === 0}>
                                <FileDown className="mr-2 h-4 w-4" />
                                Excel
                            </Button>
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
                                ) : searched && allMovements.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-48 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <History className="h-8 w-8 text-muted-foreground"/>
                                                <p className="font-semibold">No se encontraron movimientos</p>
                                                <p className="text-muted-foreground text-sm">
                                                    Pruebe con otros filtros.
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : !searched ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-48 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <History className="h-8 w-8 text-muted-foreground"/>
                                                <p className="font-semibold">Realice una búsqueda</p>
                                                <p className="text-muted-foreground text-sm">
                                                    Utilice los filtros para ver los movimientos de inventario.
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    allMovements.map((movement, index) => {
                                        const config = getMovementConfig(movement);
                                        const isOutgoing = movement.quantity < 0;
                                        const displayQuantity = Math.abs(movement.quantity);
                                        const sign = isOutgoing ? '-' : '+';
                                        
                                        return (
                                            <TableRow key={movement.id} className={cn(index % 2 !== 0 && 'bg-slate-50 dark:bg-slate-800/50')}>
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
