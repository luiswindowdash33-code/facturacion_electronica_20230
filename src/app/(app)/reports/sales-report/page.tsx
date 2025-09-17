
'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, CalendarIcon, TrendingUp, TrendingDown, Package, Coins, BarChart, Percent, DollarSign } from "lucide-react";
import { format } from "date-fns";
import { es } from 'date-fns/locale';
import { cn } from "@/lib/utils";
import { getSalesReport } from './actions';
import type { DateRange } from "react-day-picker";
import { Bar, BarChart as RechartsBarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"

interface KpiData {
    totalSales: number;
    cogs: number;
    grossProfit: number;
    profitMargin: number;
}

interface ChartData {
    name: string;
    [key: string]: any;
}

interface ReportData {
    kpis: KpiData;
    charts: {
        mostProfitable: ChartData[];
        leastProfitable: ChartData[];
        mostRotated: ChartData[];
        leastRotated: ChartData[];
    };
}

const formatCurrency = (value: number) => `S/ ${value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatInteger = (value: number) => Math.round(value).toString();
const formatPercentage = (value: number) => `${value.toFixed(2)}%`;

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

function CustomBarChart({ data, dataKey, title }: { data: ChartData[], dataKey: string, title: string }) {
    const chartConfig = {
      [dataKey]: {
        label: dataKey,
        color: dataKey === "Ganancia" ? "hsl(var(--chart-1))" : "hsl(var(--chart-2))",
      },
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                 {data.length > 0 ? (
                    <ChartContainer config={chartConfig} className="h-[250px] w-full">
                        <RechartsBarChart
                            data={data}
                            layout="vertical"
                            margin={{ left: 20, right: 20, top: 5, bottom: 5 }}
                        >
                            <CartesianGrid horizontal={false} />
                            <YAxis
                                dataKey="name"
                                type="category"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={10}
                                width={120}
                                className="text-xs"
                            />
                            <XAxis type="number" dataKey={dataKey} hide />
                            <Tooltip 
                                cursor={{ fill: 'hsl(var(--muted))' }}
                                content={<ChartTooltipContent 
                                    formatter={(value) => dataKey === "Ganancia" ? formatCurrency(value as number) : formatInteger(value as number)}
                                />} 
                            />
                            <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={4} />
                        </RechartsBarChart>
                    </ChartContainer>
                ) : (
                    <div className="flex items-center justify-center h-[250px] text-muted-foreground">
                        No hay datos suficientes para mostrar.
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

export default function SalesReportPage() {
    const [date, setDate] = useState<DateRange | undefined>({ from: new Date(), to: new Date() });
    const [reportData, setReportData] = useState<ReportData | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleGenerateReport = async () => {
        if (!date?.from || !date?.to) {
            setError("Por favor, seleccione un rango de fechas válido.");
            return;
        }

        setIsLoading(true);
        setError(null);
        setReportData(null);

        try {
            const { data, error: fetchError } = await getSalesReport({ from: date.from, to: date.to });
            if (fetchError) throw new Error(fetchError);
            if (data) setReportData(data);
        } catch (e: any) {
            setError(e.message || "Ocurrió un error al generar el reporte.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col gap-6 p-4 md:p-8">
            <header>
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reportes</BreadcrumbPage></BreadcrumbItem>
                         <BreadcrumbSeparator />
                        <BreadcrumbItem><BreadcrumbPage>Reporte de Ventas</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
                <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Ventas y Rentabilidad</h1>
                <p className="text-muted-foreground">Analice la rentabilidad de su negocio y el rendimiento de sus productos.</p>
            </header>

            <Card>
                <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row items-end gap-4">
                        <div className="grid gap-2 flex-1 w-full">
                            <Label htmlFor="date">Rango de Fechas</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        id="date"
                                        variant={"outline"}
                                        className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {date?.from ? (date.to ? (<>{format(date.from, "LLL dd, y", { locale: es })} - {format(date.to, "LLL dd, y", { locale: es })}</>) : (format(date.from, "LLL dd, y", { locale: es }))) : (<span>Seleccionar rango</span>)}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} locale={es} />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <Button className="w-full sm:w-auto" onClick={handleGenerateReport} disabled={isLoading}>
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                            Generar Reporte
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {isLoading && (
                <div className="flex flex-col items-center justify-center h-64 text-center">
                    <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
                    <p className="mt-4 text-lg font-semibold">Analizando datos...</p>
                    <p className="text-muted-foreground">Calculando rentabilidad, por favor espere.</p>
                </div>
            )}

            {error && (
                <div className="flex flex-col items-center justify-center h-64 text-center text-red-600">
                    <AlertTriangle className="h-12 w-12" />
                    <p className="mt-4 text-lg font-semibold">Error al generar el reporte</p>
                    <p className="text-muted-foreground">{error}</p>
                </div>
            )}

            {reportData && !isLoading && (
                <div className="space-y-6">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <KpiCard title="Ventas Totales (sin IGV)" value={reportData.kpis.totalSales} icon={DollarSign} formatFn={formatCurrency} />
                        <KpiCard title="Costo de Mercadería (CMV)" value={reportData.kpis.cogs} icon={Coins} formatFn={formatCurrency} />
                        <KpiCard title="Ganancia Bruta" value={reportData.kpis.grossProfit} icon={TrendingUp} formatFn={formatCurrency} />
                        <KpiCard title="Margen de Ganancia" value={reportData.kpis.profitMargin} icon={Percent} formatFn={formatPercentage} />
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                        <CustomBarChart data={reportData.charts.mostProfitable} dataKey="Ganancia" title="Top 5 Productos Más Rentables" />
                        <CustomBarChart data={reportData.charts.leastProfitable} dataKey="Ganancia" title="Top 5 Productos Menos Rentables" />
                        <CustomBarChart data={reportData.charts.mostRotated} dataKey="Unidades" title="Top 5 Productos con Mayor Rotación" />
                        <CustomBarChart data={reportData.charts.leastRotated} dataKey="Unidades" title="Top 5 Productos con Menor Rotación" />
                    </div>
                </div>
            )}
        </div>
    );
}
