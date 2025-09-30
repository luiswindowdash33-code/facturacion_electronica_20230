

'use client';

import * as React from 'react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, AlertTriangle, TrendingUp, TrendingDown, Coins, Percent, DollarSign, Minus, Warehouse, Store } from "lucide-react";
import { format, subDays, startOfYear, endOfYear, getYear, parseISO } from "date-fns";
import { es } from 'date-fns/locale';
import { Area, AreaChart, Bar, BarChart, Line, LineChart, Tooltip, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend, LabelList, Pie, PieChart, Cell } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { getDashboardData } from './actions';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/(app)/empresas/page';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

const formatCurrency = (value: number) => `S/ ${value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatPercentage = (value: number) => `${value.toFixed(1)}%`;
const formatUnits = (value: number) => `${value.toLocaleString('es-PE')} und.`;
const truncateText = (text: string, maxLength: number) => {
    if (text.length <= maxLength) return text;
    return `${text.substring(0, maxLength)}...`;
}

const formatNumberCompact = (value: number): string => {
    if (value < 1000) {
        return value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    
    const formatter = new Intl.NumberFormat('en-US', {
        notation: 'compact',
        compactDisplay: 'short',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    });

    return formatter.format(value);
};


const dateRanges: { [key: string]: { label: string, range: () => { from: Date, to: Date } } } = {
    'last_7_days': { label: 'Últimos 7 días', range: () => ({ from: subDays(new Date(), 6), to: new Date() }) },
    'last_15_days': { label: 'Últimos 15 días', range: () => ({ from: subDays(new Date(), 14), to: new Date() }) },
    'last_30_days': { label: 'Últimos 30 días', range: () => ({ from: subDays(new Date(), 29), to: new Date() }) },
    'monthly': { label: 'Meses (Año Actual)', range: () => ({ from: startOfYear(new Date()), to: endOfYear(new Date()) }) },
};

const CATEGORY_COLORS = ["#2563eb", "#f97316", "#16a34a", "#9333ea", "#eab308", "#64748b", "#dc2626", "#0891b2"];

function KpiCard({ 
    title, 
    value, 
    icon: Icon, 
    formatFn = (v: number) => v.toString(),
    comparisonValue,
    comparisonLabel = "vs período anterior",
    iconColor = "text-muted-foreground"
}: { 
    title: string, 
    value: number, 
    icon: React.ElementType, 
    formatFn?: (v: number) => string,
    comparisonValue?: number,
    comparisonLabel?: string,
    iconColor?: string,
}) {
    const hasComparison = typeof comparisonValue === 'number' && !isNaN(comparisonValue);
    const isPositive = hasComparison && comparisonValue >= 0;
    const isNeutral = hasComparison && Math.abs(comparisonValue) < 0.01;
    const TrendIcon = isPositive ? TrendingUp : TrendingDown;

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                <Icon className={cn("h-6 w-6", iconColor)} />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{formatFn(value)}</div>
                 {hasComparison && (
                    <div className="flex items-center text-xs mt-2">
                        <span className={`flex items-center gap-1 font-semibold ${isNeutral ? 'text-muted-foreground' : isPositive ? 'text-green-600' : 'text-red-600'}`}>
                            {isNeutral ? <Minus className="h-3 w-3" /> : <TrendIcon className="h-3 w-3" />}
                            {comparisonValue.toFixed(1)}%
                        </span>
                        <span className="ml-2 text-muted-foreground truncate">{comparisonLabel}</span>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function SalesTrendChart({ data, isLoading, dateRange, onTimeRangeChange }: { data: any[], isLoading: boolean, dateRange: string, onTimeRangeChange: (range: string) => void }) {
    const isMobile = useIsMobile();
    
    const chartData = React.useMemo(() => {
        if (!data || data.length === 0) return [];
        return data.map(d => ({
            ...d,
            date: d.date.charAt(0).toUpperCase() + d.date.slice(1)
        }));
    }, [data]);

    const tickInterval = isMobile 
        ? Math.max(0, Math.floor(chartData.length / 4) -1)
        : (chartData.length > 10 ? Math.floor(chartData.length / 10) : 0);
        
    const chartConfig = {
      Ventas: {
        label: "Ventas",
        color: "hsl(var(--chart-1))",
      },
      Ganancia: {
        label: "Ganancia",
        color: "hsl(var(--chart-2))",
      },
    } satisfies React.ComponentProps<typeof ChartContainer>["config"]
    
    return (
        <Card>
            <CardHeader className="flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <CardTitle>Tendencia de Ventas y Ganancias</CardTitle>
                    <CardDescription>Evolución de ingresos y rentabilidad.</CardDescription>
                </div>
                 <div className="flex gap-2 flex-wrap">
                    <Select value={dateRange} onValueChange={onTimeRangeChange}>
                        <SelectTrigger className="w-full sm:w-[180px]">
                            <SelectValue placeholder="Seleccionar período" />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.entries(dateRanges).map(([key, { label }]) => (
                                <SelectItem key={key} value={key}>{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </CardHeader>
            <CardContent>
                {isLoading ? (
                     <div className="flex items-center justify-center h-[300px]">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <ChartContainer config={chartConfig} className="h-[300px] w-full">
                        <AreaChart
                          accessibilityLayer
                          data={chartData}
                          margin={{
                            left: 12,
                            right: 12,
                            top: 10,
                          }}
                        >
                          <CartesianGrid vertical={false} />
                          <XAxis
                            dataKey="date"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            tickFormatter={(value) => value}
                            interval={tickInterval}
                            tick={{ fontSize: 12 }}
                          />
                           <YAxis hide={isMobile} tickFormatter={(value) => `S/${value / 1000}k`} tick={{ fontSize: 12 }} />
                           <ChartTooltip
                            cursor={{ stroke: 'black', strokeWidth: 2 }}
                            content={
                              <ChartTooltipContent
                                indicator="dot"
                                formatter={(value, name, item) => {
                                  const payloadKey = name as keyof typeof chartConfig;
                                  return (
                                    <div className="flex items-center gap-2">
                                      <div
                                        className="h-3 w-3 rounded-full"
                                        style={{
                                          backgroundColor: chartConfig[payloadKey].color,
                                        }}
                                      />
                                      <div className="flex w-full justify-between">
                                        <span className="text-muted-foreground">
                                          {chartConfig[payloadKey].label}
                                        </span>
                                        <span className="font-bold">{formatCurrency(value as number)}</span>
                                      </div>
                                    </div>
                                  );
                                }}
                                labelFormatter={(label, payload) => {
                                    if (!payload || payload.length === 0) return null;
                                    const item = payload[0];
                                    const fullDate = item.payload?.fullDate;

                                    if (fullDate) {
                                        try {
                                            return format(parseISO(fullDate), "dd MMMM, yyyy", { locale: es });
                                        } catch (e) {
                                            return fullDate;
                                        }
                                    }
                                    return label;
                                }}
                                labelClassName="font-bold"
                              />
                            }
                          />
                          <defs>
                            <linearGradient id="fillVentas" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="5%"
                                stopColor="var(--color-Ventas)"
                                stopOpacity={0.8}
                              />
                              <stop
                                offset="95%"
                                stopColor="var(--color-Ventas)"
                                stopOpacity={0.1}
                              />
                            </linearGradient>
                            <linearGradient id="fillGanancia" x1="0" y1="0" x2="0" y2="1">
                               <stop
                                offset="5%"
                                stopColor="var(--color-Ganancia)"
                                stopOpacity={0.8}
                              />
                              <stop
                                offset="95%"
                                stopColor="var(--color-Ganancia)"
                                stopOpacity={0.1}
                              />
                            </linearGradient>
                          </defs>
                          <Area
                            dataKey="Ventas"
                            type="natural"
                            fill="url(#fillVentas)"
                            fillOpacity={0.4}
                            stroke="var(--color-Ventas)"
                            strokeWidth={2.5}
                            activeDot={{r: 6}}
                            style={{
                                filter: 'drop-shadow(0 4px 6px hsla(var(--chart-1), 0.3))'
                            } as React.CSSProperties}
                          />
                          <Area
                            dataKey="Ganancia"
                            type="natural"
                            fill="url(#fillGanancia)"
                            fillOpacity={0.4}
                            stroke="var(--color-Ganancia)"
                            strokeWidth={2.5}
                            activeDot={{r: 6}}
                            style={{
                                filter: 'drop-shadow(0 4px 6px hsla(var(--chart-2), 0.3))'
                            } as React.CSSProperties}
                          />
                           <Legend />
                        </AreaChart>
                      </ChartContainer>
                )}
            </CardContent>
        </Card>
    );
}

const DonutChartLabel = ({ viewBox, total }: { viewBox?: any, total: number }) => {
    if (viewBox) {
        const { cx, cy } = viewBox;
        return (
            <>
                <text x={cx} y={cy - 8} textAnchor="middle" dominantBaseline="central" className="fill-foreground text-3xl font-bold">
                    {formatNumberCompact(total)}
                </text>
                 <text x={cx} y={cy + 12} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground text-sm">
                    SOLES
                </text>
            </>
        );
    }
    return null;
};


const CategoryTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const totalCategoryValue = payload[0].value;
    
    return (
      <div className="overflow-hidden rounded-lg border bg-background shadow-lg max-w-sm">
        <div className="bg-black p-2 text-center text-white font-bold text-xs">
          {data.name}
        </div>
        <div className="p-2 space-y-2">
            <div className="flex justify-between font-bold text-base">
                <span>Venta Total:</span>
                <span>{formatCurrency(totalCategoryValue)}</span>
            </div>
            <p className="text-xs font-bold text-muted-foreground uppercase pt-2">Detalle de Productos</p>
            <ScrollArea className="h-40">
              <Table className="text-xs">
                <TableHeader>
                    <TableRow>
                        <TableHead className="h-auto p-1">Producto</TableHead>
                        <TableHead className="h-auto p-1 text-center">Cant.</TableHead>
                        <TableHead className="h-auto p-1 text-right">Venta</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                  {data.products.map((product: any, index: number) => (
                    <TableRow key={index}>
                        <TableCell className="p-1">{truncateText(product.name, 25)}</TableCell>
                        <TableCell className="p-1 text-center">{product.quantity}</TableCell>
                        <TableCell className="p-1 text-right font-medium">{formatCurrency(product.revenue)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
        </div>
      </div>
    );
  }
  return null;
};

export default function DashboardProPage() {
    const [period, setPeriod] = useState<string>('last_7_days');
    const [topN, setTopN] = useState<number>(5);
    const [lowStockN, setLowStockN] = useState<number>(5);
    const [noMovementN, setNoMovementN] = useState<number>(5);
    const [data, setData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [currentUser, setCurrentUser] = useState<any>(null);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
    

    const handleGenerateReport = useCallback(async (newPeriod: string, branchId: string) => {
        setPeriod(newPeriod);
        const rangeGenerator = dateRanges[newPeriod];
        if (!rangeGenerator) return;

        const dateRange = rangeGenerator.range();
        
        setIsLoading(true);
        setError(null);
        setData(null);

        try {
            const tiendaIdNum = branchId === 'all' ? undefined : Number(branchId);
            const result = await getDashboardData(dateRange, newPeriod, topN, lowStockN, noMovementN, tiendaIdNum);
            setData(result);
        } catch (e: any) {
            setError(e.message || "Ocurrió un error al generar el dashboard.");
        } finally {
            setIsLoading(false);
        }
    }, [lowStockN, noMovementN, topN]);
    
    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            const user = JSON.parse(storedUser);
            setCurrentUser(user);
            if (user.role === 'Colaborador' && user.tienda_id) {
                setSelectedBranchId(user.tienda_id.toString());
            }
        }
        
        async function fetchBranches() {
            const { data, error } = await supabaseClient.from('empresas').select('*');
            if (error) {
                setError("No se pudieron cargar las tiendas para el filtro.");
            } else {
                setBranches(data || []);
            }
        }
        fetchBranches();
    }, []);

    useEffect(() => {
        if (currentUser) {
            handleGenerateReport(period, selectedBranchId);
        }
    }, [period, selectedBranchId, currentUser, handleGenerateReport, topN, lowStockN, noMovementN]);

    const onBranchChange = (branchId: string) => {
        setSelectedBranchId(branchId);
    };
    
    const totalCategorySales = useMemo(() => {
      if (!data?.charts?.byCategory) return 0;
      return data.charts.byCategory.reduce((acc: number, cat: { value: number }) => acc + cat.value, 0);
    }, [data]);

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Dashboard de Negocio</h1>
                    <p className="text-muted-foreground">Análisis de ventas, rentabilidad y tendencias de inventario.</p>
                </div>
                 <div className="w-full sm:w-auto">
                    {currentUser?.role === 'Administrador' && (
                         <div className="space-y-2">
                            <Label htmlFor="branch-select" className="flex items-center gap-2 text-sm"><Store className="h-4 w-4"/> Filtrar por Tienda</Label>
                            <Select value={selectedBranchId} onValueChange={onBranchChange}>
                                <SelectTrigger id="branch-select" className="w-full sm:w-[220px]">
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
                </div>
            </header>

            {isLoading && !data && (
                <div className="flex flex-col items-center justify-center h-96 text-center">
                    <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
                    <p className="mt-4 text-lg font-semibold">Analizando datos...</p>
                    <p className="text-muted-foreground">Cargando la inteligencia de su negocio.</p>
                </div>
            )}
            {error && (
                <div className="flex flex-col items-center justify-center h-96 text-center text-red-600">
                    <AlertTriangle className="h-12 w-12" />
                    <p className="mt-4 text-lg font-semibold">Error al Cargar Dashboard</p>
                    <p className="text-muted-foreground">{error}</p>
                </div>
            )}
            {data && (
                <div className="space-y-6">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <KpiCard title="Ventas Totales (sin IGV)" value={data.kpis.totalSales} icon={DollarSign} formatFn={formatCurrency} comparisonValue={data.kpis.totalSales_comparison} iconColor="text-violet-600" />
                        <KpiCard title="Ganancia Bruta" value={data.kpis.grossProfit} icon={TrendingUp} formatFn={formatCurrency} comparisonValue={data.kpis.grossProfit_comparison} iconColor="text-green-600" />
                        <KpiCard title="Margen de Ganancia" value={data.kpis.profitMargin} icon={Percent} formatFn={formatPercentage} comparisonValue={data.kpis.profitMargin_comparison} comparisonLabel="pts. vs período anterior" iconColor="text-blue-600" />
                        <KpiCard title="Valor de Inventario" value={data.kpis.inventoryValue} icon={Warehouse} formatFn={formatCurrency} iconColor="text-amber-600" />
                    </div>
                    
                    <SalesTrendChart 
                        data={data.charts.trend || []}
                        isLoading={isLoading}
                        dateRange={period} 
                        onTimeRangeChange={setPeriod} 
                    />
                    
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                         <Card className="lg:col-span-1">
                            <CardHeader>
                                <CardTitle>Ventas por Categoría</CardTitle>
                                <CardDescription>Composición de las ventas totales.</CardDescription>
                            </CardHeader>
                             <CardContent className="flex flex-col items-center justify-center gap-4">
                                {data.charts.byCategory.length > 0 ? (
                                    <>
                                        <div className="h-[300px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <PieChart>
                                                    <Tooltip
                                                        cursor={{ fill: 'hsl(var(--muted))' }}
                                                        content={<CategoryTooltip />}
                                                    />
                                                    <Pie
                                                        data={data.charts.byCategory}
                                                        dataKey="value"
                                                        nameKey="name"
                                                        cx="50%"
                                                        cy="50%"
                                                        innerRadius="80%"
                                                        outerRadius="90%"
                                                        paddingAngle={2}
                                                        startAngle={90}
                                                        endAngle={-270}
                                                    >
                                                        {data.charts.byCategory.map((entry: any, index: number) => (
                                                            <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} className="stroke-background outline-none ring-0 focus:outline-none" />
                                                        ))}
                                                        <LabelList 
                                                            dataKey="value"
                                                            content={<DonutChartLabel total={totalCategorySales} />} 
                                                            position="center" 
                                                        />
                                                    </Pie>
                                                </PieChart>
                                            </ResponsiveContainer>
                                        </div>
                                        <div className="w-full px-4">
                                            <Table>
                                                <TableBody>
                                                    {data.charts.byCategory.map((cat: { name: string, value: number }, index: number) => {
                                                        const percentage = totalCategorySales > 0 ? (cat.value / totalCategorySales) * 100 : 0;
                                                        return (
                                                            <TableRow key={cat.name}>
                                                                <TableCell className="font-medium flex items-center gap-3">
                                                                    <div className="h-4 w-4 rounded-[4px]" style={{ backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}></div>
                                                                    {cat.name}
                                                                </TableCell>
                                                                <TableCell className="text-right font-bold">{formatPercentage(percentage)}</TableCell>
                                                            </TableRow>
                                                        )
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    </>
                                ) : (
                                    <div className="h-[350px] flex items-center justify-center text-center text-muted-foreground">No hay datos de categorías</div>
                                )}
                            </CardContent>
                        </Card>
                        <Card>
                             <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                                <div>
                                    <CardTitle>Top {topN} Productos Rentables</CardTitle>
                                    <CardDescription>Productos que generan más ganancia.</CardDescription>
                                </div>
                                <div className="w-full sm:w-[120px] shrink-0">
                                    <Select value={String(topN)} onValueChange={(val) => setTopN(Number(val))}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="5">Top 5</SelectItem>
                                            <SelectItem value="10">Top 10</SelectItem>
                                            <SelectItem value="15">Top 15</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardHeader>
                             <CardContent className="pl-0">
                                <ResponsiveContainer width="100%" height={350}>
                                    <BarChart 
                                        data={data.charts.mostProfitable} 
                                        layout="vertical"
                                        margin={{ left: 0, right: 20 }}
                                      >
                                        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                                        <XAxis type="number" hide />
                                        <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} width={120} tickFormatter={(value) => truncateText(value, 15)} />
                                        <Tooltip
                                            cursor={{ fill: 'hsl(var(--muted))' }}
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length) {
                                                    const data = payload[0].payload;
                                                    return (
                                                        <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-sm shadow-lg w-96 z-50">
                                                            <div className="bg-blue-600 p-2 px-3 text-white font-bold">{data.name}</div>
                                                            <div className="p-3 flex justify-around items-center text-center border-b border-slate-700 text-xs">
                                                                <div>
                                                                    <span className="font-semibold text-slate-400 uppercase">Ganancia Total:</span>
                                                                    <p className="font-bold text-lg text-lime-400">{formatCurrency(data.Ganancia)}</p>
                                                                </div>
                                                                <div className="w-px h-8 bg-slate-700"></div>
                                                                <div>
                                                                    <span className="font-semibold text-slate-400 uppercase">Cant. Vendidas:</span>
                                                                    <p className="font-bold text-lg text-lime-400">{formatUnits(data.totalSold)}</p>
                                                                </div>
                                                            </div>
                                                            <div className="p-3 h-64">
                                                                <ResponsiveContainer width="100%" height="100%">
                                                                    <BarChart data={data.monthlyProfitData} margin={{ top: 20, right: 10, left: 0, bottom: 5 }}>
                                                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.2)" vertical={false} />
                                                                        <XAxis
                                                                            dataKey="month"
                                                                            tick={{ fontSize: 10, fill: '#FFFFFF' }}
                                                                            axisLine={false}
                                                                            tickLine={false}
                                                                            tickFormatter={(value) => value.charAt(0).toUpperCase() + value.slice(1)}
                                                                        />
                                                                        <YAxis hide />
                                                                        <Tooltip
                                                                            cursor={{ fill: 'rgba(100, 116, 139, 0.3)' }}
                                                                            contentStyle={{
                                                                                fontSize: '10px',
                                                                                padding: '4px 8px',
                                                                                borderRadius: '6px',
                                                                                border: '1px solid hsl(var(--border))',
                                                                                background: 'hsl(var(--background))'
                                                                            }}
                                                                            labelStyle={{ fontWeight: 'bold' }}
                                                                            formatter={(value: number) => [formatCurrency(value), 'Ganancia']}
                                                                        />
                                                                        <Bar dataKey="Ganancia" fill="#86efac" radius={[2, 2, 0, 0]}>
                                                                            <LabelList
                                                                                dataKey="Ganancia"
                                                                                position="top"
                                                                                offset={4}
                                                                                className="fill-white font-semibold"
                                                                                fontSize={14}
                                                                                formatter={(value: number) => value > 0 ? formatCurrency(value) : ''}
                                                                            />
                                                                        </Bar>
                                                                    </BarChart>
                                                                </ResponsiveContainer>
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <Bar dataKey="Ganancia" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]}>
                                           <LabelList
                                                dataKey="Ganancia"
                                                position="right"
                                                offset={8}
                                                className="fill-foreground font-semibold text-xs"
                                                formatter={(value: number) => formatCurrency(value)}
                                            />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                        <Card>
                            <Tabs defaultValue="lowStock" className="w-full">
                                <CardHeader className="flex-row items-start justify-between gap-4">
                                     <TabsList className="grid w-full grid-cols-2">
                                        <TabsTrigger value="lowStock">
                                            Bajo Stock
                                        </TabsTrigger>
                                        <TabsTrigger value="noMovement">
                                            Sin Movimiento
                                        </TabsTrigger>
                                    </TabsList>
                                </CardHeader>
                                <TabsContent value="lowStock">
                                     <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-6 pb-4">
                                        <div>
                                            <CardTitle>Top {lowStockN} con Bajo Stock</CardTitle>
                                            <CardDescription>Productos que necesitan reposición.</CardDescription>
                                        </div>
                                         <div className="w-full sm:w-[120px] shrink-0">
                                            <Select value={String(lowStockN)} onValueChange={(val) => setLowStockN(Number(val))}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="5">Top 5</SelectItem>
                                                    <SelectItem value="10">Top 10</SelectItem>
                                                    <SelectItem value="15">Top 15</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <CardContent className="pl-0">
                                        <ResponsiveContainer width="100%" height={250}>
                                            <BarChart 
                                              data={data.charts.lowStock} 
                                              layout="vertical"
                                              margin={{ left: 0, right: 20 }}
                                            >
                                                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                                                <XAxis type="number" dataKey="Stock" hide />
                                                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} width={120} tickFormatter={(value) => truncateText(value, 15)} />
                                                <Tooltip 
                                                    cursor={{fill: 'hsl(var(--muted))'}}
                                                    content={({ active, payload }) => {
                                                        if (active && payload && payload.length) {
                                                            const data = payload[0].payload;
                                                            return (
                                                                <div className="overflow-hidden rounded-lg border bg-background text-sm shadow-sm">
                                                                     <div className="bg-blue-600 p-2 px-3 text-white font-bold">{data.name}</div>
                                                                     <div className="p-3 grid grid-cols-2 gap-x-4 gap-y-1">
                                                                        <span className="font-semibold text-muted-foreground">Stock</span>
                                                                        <span className="font-bold text-right">{formatUnits(data.Stock)}</span>
                                                                    </div>
                                                                </div>
                                                            );
                                                        }
                                                        return null;
                                                    }}
                                                />
                                                <Bar dataKey="Stock" fill="hsl(var(--chart-4))" radius={[0, 4, 4, 0]}>
                                                    <LabelList
                                                        dataKey="Stock"
                                                        position="right"
                                                        offset={8}
                                                        className="fill-foreground font-semibold text-xs"
                                                        formatter={(value: number) => formatUnits(value)}
                                                    />
                                                </Bar>
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </CardContent>
                                </TabsContent>
                                <TabsContent value="noMovement">
                                     <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-6 pb-4">
                                        <div>
                                            <CardTitle>Top {noMovementN} Sin Movimiento</CardTitle>
                                            <CardDescription>Productos sin ventas en últimos 30 días.</CardDescription>
                                        </div>
                                         <div className="w-full sm:w-[120px] shrink-0">
                                            <Select value={String(noMovementN)} onValueChange={(val) => setNoMovementN(Number(val))}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="5">Top 5</SelectItem>
                                                    <SelectItem value="10">Top 10</SelectItem>
                                                    <SelectItem value="15">Top 15</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                     <CardContent className="pl-0">
                                        <ResponsiveContainer width="100%" height={250}>
                                            <BarChart 
                                              data={data.charts.noMovement} 
                                              layout="vertical"
                                               margin={{ left: 0, right: 20 }}
                                            >
                                                <CartesianGrid horizontal={false} strokeDasharray="3 3"/>
                                                <XAxis type="number" dataKey="value" hide />
                                                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} width={120} tickFormatter={(value) => truncateText(value, 15)} />
                                                 <Tooltip 
                                                    cursor={{fill: 'hsl(var(--muted))'}}
                                                    content={({ active, payload }) => {
                                                        if (active && payload && payload.length) {
                                                            const data = payload[0].payload;
                                                            return (
                                                                <div className="overflow-hidden rounded-lg border bg-background text-sm shadow-sm">
                                                                    <div className="bg-blue-600 p-2 px-3 text-white font-bold">{data.name}</div>
                                                                    <div className="p-3 grid grid-cols-2 gap-x-4 gap-y-1">
                                                                        <span className="font-semibold text-muted-foreground">Stock</span>
                                                                        <span className="font-bold text-right">{formatUnits(data.value)}</span>
                                                                    </div>
                                                                </div>
                                                            );
                                                        }
                                                        return null;
                                                    }}
                                                />
                                                <Bar dataKey="value" name="Stock" fill="hsl(var(--chart-5))" radius={[0, 4, 4, 0]}>
                                                    <LabelList
                                                        dataKey="value"
                                                        position="right"
                                                        offset={8}
                                                        className="fill-foreground font-semibold text-xs"
                                                        formatter={(value: number) => formatUnits(value)}
                                                    />
                                                </Bar>
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </CardContent>
                                </TabsContent>
                            </Tabs>
                        </Card>
                    </div>
                </div>
            )}
        </div>
    );
}

    
