
'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Search, Loader2, AlertTriangle, CalendarIcon, TrendingUp, Coins, Percent, DollarSign } from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";
import { es } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import type { DateRange } from "react-day-picker";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, Legend, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { getDashboardData } from './actions';

const formatCurrency = (value: number) => `S/ ${value.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const formatPercentage = (value: number) => `${value.toFixed(1)}%`;

function KpiCard({ title, value, icon: Icon, formatFn = (v: number) => v.toString() }: { title: string, value: number, icon: React.ElementType, formatFn?: (v: number) => string }) {
    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{formatFn(value)}</div>
            </CardContent>
        </Card>
    );
}

function SalesTrendChart({ allChartData }: { allChartData: any[] }) {
    const [timeRange, setTimeRange] = useState<'30d' | 'this_month' | 'this_year'>('30d');

    const filteredData = React.useMemo(() => {
        const now = new Date();
        if (timeRange === 'this_month') {
            const start = startOfMonth(now);
            return allChartData.filter(d => new Date(d.fullDate) >= start);
        }
        if (timeRange === 'this_year') {
            const start = startOfYear(now);
            const monthlyData: { [key: string]: { Ventas: number, Ganancia: number } } = {};
            allChartData.forEach(d => {
                const date = new Date(d.fullDate);
                if (date >= start) {
                    const month = format(date, 'MMM', { locale: es });
                    if (!monthlyData[month]) {
                        monthlyData[month] = { Ventas: 0, Ganancia: 0 };
                    }
                    monthlyData[month].Ventas += d.Ventas;
                    monthlyData[month].Ganancia += d.Ganancia;
                }
            });
            return Object.entries(monthlyData).map(([name, values]) => ({
                date: name.charAt(0).toUpperCase() + name.slice(1),
                ...values
            }));
        }
        // Default to last 30 days from original data
        return allChartData.slice(-30);
    }, [allChartData, timeRange]);

    const tickInterval = Math.max(1, Math.floor(filteredData.length / 7));

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between">
                <div>
                    <CardTitle>Tendencia de Ventas y Ganancias</CardTitle>
                    <CardDescription>Evolución de ingresos y rentabilidad.</CardDescription>
                </div>
                <div className="flex gap-2">
                    <Button size="sm" variant={timeRange === '30d' ? 'default' : 'outline'} onClick={() => setTimeRange('30d')}>Últimos 30 días</Button>
                    <Button size="sm" variant={timeRange === 'this_month' ? 'default' : 'outline'} onClick={() => setTimeRange('this_month')}>Este Mes</Button>
                    <Button size="sm" variant={timeRange === 'this_year' ? 'default' : 'outline'} onClick={() => setTimeRange('this_year')}>Este Año</Button>
                </div>
            </CardHeader>
            <CardContent>
                <ChartContainer config={{}} className="h-[300px] w-full">
                    <LineChart accessibilityLayer data={filteredData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                        <CartesianGrid vertical={false} />
                        <XAxis 
                            dataKey="date" 
                            tickLine={false} 
                            axisLine={false} 
                            tickMargin={8}
                            interval={timeRange !== 'this_year' ? tickInterval : 0}
                        />
                        <YAxis tickFormatter={(value) => `S/${value / 1000}k`} />
                        <Tooltip content={<ChartTooltipContent indicator="dot" formatter={(value) => formatCurrency(value as number)} />} />
                        <Legend />
                        <Line dataKey="Ventas" type="monotone" stroke="var(--color-chart-2)" strokeWidth={2} dot={false} />
                        <Line dataKey="Ganancia" type="monotone" stroke="var(--color-chart-1)" strokeWidth={2} dot={false} />
                    </LineChart>
                </ChartContainer>
            </CardContent>
        </Card>
    );
}


export default function DashboardProPage() {
    const [date, setDate] = useState<DateRange | undefined>({ 
        from: subDays(new Date(), 29), 
        to: new Date() 
    });
    const [data, setData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const handleGenerateReport = async (range?: DateRange) => {
        const dateRange = range || date;
        if (!dateRange?.from || !dateRange?.to) {
            setError("Por favor, seleccione un rango de fechas válido.");
            return;
        }
        setIsLoading(true);
        setError(null);
        setData(null);
        try {
            // Siempre pedimos los datos de todo el año para el gráfico de tendencias.
            const trendRange = { from: startOfYear(new Date()), to: endOfYear(new Date()) };
            const result = await getDashboardData({ from: dateRange.from, to: dateRange.to });
            const trendResult = await getDashboardData(trendRange);

            setData({
                kpis: result.kpis,
                charts: {
                    trend: trendResult.charts.trend, // Usamos los datos de todo el año para el gráfico de tendencias
                    byCategory: result.charts.byCategory,
                    mostProfitable: result.charts.mostProfitable,
                }
            });

        } catch (e: any) {
            setError(e.message || "Ocurrió un error al generar el dashboard.");
        } finally {
            setIsLoading(false);
        }
    };
    
    useEffect(() => {
        handleGenerateReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    
    const handleDateChange = (newDate: DateRange | undefined) => {
        setDate(newDate);
        if(newDate?.from && newDate?.to) {
            handleGenerateReport(newDate);
        }
    }


    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Dashboard de Negocio</h1>
                    <p className="text-muted-foreground">Análisis de ventas, rentabilidad y tendencias.</p>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button
                                id="date"
                                variant={"outline"}
                                className={cn("w-full sm:w-[260px] justify-start text-left font-normal", !date && "text-muted-foreground")}
                            >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {date?.from ? (date.to ? (<>{format(date.from, "dd LLL, y", { locale: es })} - {format(date.to, "dd LLL, y", { locale: es })}</>) : (format(date.from, "dd LLL, y", { locale: es }))) : (<span>Seleccionar rango</span>)}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="end">
                            <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={handleDateChange} numberOfMonths={2} locale={es} />
                        </PopoverContent>
                    </Popover>
                    <Button className="w-full sm:w-auto" onClick={() => handleGenerateReport()} disabled={isLoading}>
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                    </Button>
                </div>
            </header>

            {isLoading && (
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
            {data && !isLoading && (
                <div className="space-y-6">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <KpiCard title="Ventas Totales (sin IGV)" value={data.kpis.totalSales} icon={DollarSign} formatFn={formatCurrency} />
                        <KpiCard title="Ganancia Bruta" value={data.kpis.grossProfit} icon={TrendingUp} formatFn={formatCurrency} />
                        <KpiCard title="Costo de Mercadería (CMV)" value={data.kpis.cogs} icon={Coins} formatFn={formatCurrency} />
                        <KpiCard title="Margen de Ganancia" value={data.kpis.profitMargin} icon={Percent} formatFn={formatPercentage} />
                    </div>
                    
                    <SalesTrendChart allChartData={data.charts.trend} />
                    
                     <div className="grid gap-6 md:grid-cols-2">
                         <Card>
                            <CardHeader>
                                <CardTitle>Ventas por Categoría</CardTitle>
                                <CardDescription>Desglose de ingresos por categoría de producto.</CardDescription>
                            </CardHeader>
                             <CardContent>
                                 <ChartContainer config={{}} className="h-[250px] w-full">
                                     <BarChart accessibilityLayer data={data.charts.byCategory} layout="vertical" margin={{ left: 20, right: 20, top: 5, bottom: 5 }}>
                                        <CartesianGrid horizontal={false} />
                                        <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={10} width={100} className="text-xs" />
                                        <XAxis type="number" dataKey="value" hide />
                                        <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={<ChartTooltipContent formatter={(value) => formatCurrency(value as number)} />} />
                                        <Bar dataKey="value" fill="var(--color-chart-2)" radius={4} />
                                    </BarChart>
                                 </ChartContainer>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Top 5 Productos Más Rentables</CardTitle>
                                <CardDescription>Productos que generan la mayor ganancia bruta en soles.</CardDescription>
                            </CardHeader>
                             <CardContent>
                                 <ChartContainer config={{}} className="h-[250px] w-full">
                                      <BarChart accessibilityLayer data={data.charts.mostProfitable} layout="vertical" margin={{ left: 20, right: 20, top: 5, bottom: 5 }}>
                                        <CartesianGrid horizontal={false} />
                                        <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={10} width={120} className="text-xs" />
                                        <XAxis type="number" dataKey="Ganancia" hide />
                                        <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={<ChartTooltipContent formatter={(value) => formatCurrency(value as number)} />} />
                                        <Bar dataKey="Ganancia" fill="var(--color-chart-1)" radius={4} />
                                    </BarChart>
                                </ChartContainer>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            )}
        </div>
    );
}

    