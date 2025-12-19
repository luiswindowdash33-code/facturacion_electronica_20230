

'use client';

import * as React from 'react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Loader2, AlertTriangle, TrendingUp, TrendingDown, Coins, Percent, DollarSign, Minus, Warehouse, Store, ShoppingCart, Target, AlertCircle, ThumbsUp, CheckCircle, ChevronDown, Rocket, Turtle, Banknote, Users, X, Package, Wallet } from "lucide-react";
import { format, subDays, startOfYear, endOfYear, getYear, parseISO, differenceInDays } from "date-fns";
import { es } from 'date-fns/locale';
import { Area, AreaChart, Bar, BarChart, Line, LineChart, Tooltip, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Legend, LabelList, Pie, PieChart, Cell } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { getDashboardData } from './actions';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/app/empresas/page';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableRow, TableHead, TableHeader } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from '@/components/ui/pagination';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";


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
  formatFn = (v) => v.toString(),
  comparisonValue,
  comparisonLabel = "vs período anterior",
}: {
  title: string;
  value: number;
  icon: React.ElementType;
  formatFn?: (v: number) => string;
  comparisonValue?: number;
  comparisonLabel?: string;
}) {
  const hasComparison = typeof comparisonValue === "number" && !isNaN(comparisonValue);
  const isPositive = hasComparison && comparisonValue >= 0;
  const isNeutral = hasComparison && Math.abs(comparisonValue) < 0.01;
  const TrendIcon = isPositive ? TrendingUp : TrendingDown;

  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-3xl font-bold">{formatFn(value)}</p>
          {hasComparison && (
            <div className="flex items-center text-xs mt-1">
              <span className={`flex items-center gap-1 font-semibold ${isNeutral ? "text-muted-foreground" : isPositive ? "text-green-600" : "text-red-600"}`}>
                {isNeutral ? <Minus className="h-3 w-3" /> : <TrendIcon className="h-3 w-3" />}
                {comparisonValue.toFixed(1)}%
              </span>
              <span className="ml-2 text-muted-foreground truncate">{comparisonLabel}</span>
            </div>
          )}
        </div>
        <div className="p-3 bg-primary/10 rounded-full">
          <Icon className="h-8 w-8 text-primary" />
        </div>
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
                            type="monotone"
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
                            type="monotone"
                            fill="url(#fillGanancia)"
                            fillOpacity={0.4}
                            stroke="var(--color-Ganancia)"
                            strokeWidth={2.5}
                            activeDot={{r: 6}}
                            style={{
                                filter: 'drop-shadow(0 4px 6px hsla(var(--chart-2), 0.3))'
                            } as React.CSSProperties}
                          />
                        </AreaChart>
                      </ChartContainer>
                )}
            </CardContent>
        </Card>
    );
}

const DonutChartLabel = ({ total }: { total: number }) => {
    return (
        <div className="flex flex-col items-center justify-center">
            <p className="text-3xl font-bold text-foreground">
                {formatNumberCompact(total)}
            </p>
            <p className="text-sm text-muted-foreground">
                SOLES
            </p>
        </div>
    );
};


const TopProductsTooltip = ({ active, payload }: { active?: boolean; payload?: any[] }) => {
    if (active && payload && payload.length) {
        // En este tooltip, no nos importa el item individual sobre el que se pasa el mouse (payload[0]).
        // En su lugar, queremos mostrar un resumen de todos los items que componen el gráfico.
        // La data completa (top 4 + Otros) la pasaremos directamente al componente del gráfico.
        const allProducts = payload[0].payload.allProducts || [];

        return (
            <div className="overflow-hidden rounded-lg border bg-background/95 p-4 text-sm shadow-md backdrop-blur-sm w-80">
                <p className="font-bold mb-3">Productos por Ingresos</p>
                <div className="space-y-2">
                    {allProducts.map((product: any, index: number) => (
                        <div key={index} className="grid grid-cols-[10px_1fr_auto_auto] items-center gap-x-3">
                             <div 
                                className="w-2.5 h-2.5 rounded-full" 
                                style={{ backgroundColor: product.fill || CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}
                            ></div>
                            <span className="truncate font-medium">{product.name}</span>
                            <span className="font-semibold text-right">{formatCurrency(product.value)}</span>
                            <span className="text-muted-foreground text-right">{formatUnits(product.quantity)}</span>
                        </div>
                    ))}
                </div>
            </div>
        );
    }
    return null;
};


const BarChartTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        const total = payload.reduce((sum, item) => sum + item.value, 0);

        return (
            <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-sm shadow-lg w-64 z-50 text-white">
                <div className="p-2 px-3 text-center font-bold capitalize border-b border-slate-700">{label}</div>
                <div className="p-3 space-y-1.5">
                    {payload.slice().reverse().map((item: any, index: number) => (
                        <div key={index} className="flex justify-between items-center text-xs">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.fill }}></span>
                                <span>{item.name}</span>
                            </div>
                            <span className="font-semibold">{formatCurrency(item.value)}</span>
                        </div>
                    ))}
                    <div className="w-full border-t border-slate-700 my-1.5"></div>
                    <div className="flex justify-between font-bold text-sm">
                        <span>Total del Mes:</span>
                        <span>{formatCurrency(total)}</span>
                    </div>
                </div>
            </div>
        );
    }
    return null;
};


type SortKey = "rotationRate" | "grossMargin" | "unitsSold" | "inventoryDays" | "default" | "slowest";

function RotationAnalysis({ analysis, isLoading }: { analysis: any, isLoading: boolean }) {
    const [currentPage, setCurrentPage] = useState(1);
    const [sortKey, setSortKey] = useState<SortKey>('default');
    const itemsPerPage = 7;

    if (isLoading) {
        return <div className="h-[450px] flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
    }
    if (!analysis || analysis.products.length === 0) {
        return <div className="h-[450px] flex items-center justify-center text-center text-muted-foreground">No hay datos de rotación para este período.</div>;
    }

    const { products, summary, recommendations } = analysis;

    const sortedProducts = useMemo(() => {
        const prods = [...products];
        switch (sortKey) {
            case 'rotationRate':
                return prods.sort((a,b) => b.rotationRate - a.rotationRate);
            case 'grossMargin':
                return prods.sort((a,b) => b.grossMargin - a.grossMargin);
            case 'unitsSold':
                return prods.sort((a,b) => b.unitsSold - a.unitsSold);
            case 'slowest':
                 return prods.sort((a, b) => a.rotationRate - b.rotationRate);
            case 'inventoryDays':
                return prods.sort((a, b) => {
                    const daysA = isFinite(a.inventoryDays) ? a.inventoryDays : -1;
                    const daysB = isFinite(b.inventoryDays) ? b.inventoryDays : -1;
                    return daysB - daysA;
                });
            default:
                 return prods.sort((a,b) => b.rotationRate - a.rotationRate);
        }
    }, [products, sortKey]);

    const totalPages = Math.ceil(sortedProducts.length / itemsPerPage);
    const paginatedProducts = sortedProducts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    
    const topSellerUnits = useMemo(() => {
        if (products.length === 0) return 0;
        return Math.max(...products.map((p: any) => p.unitsSold));
    }, [products]);
    
    const getProgressColor = (unitsSold: number) => {
      if (topSellerUnits <= 0) return 'bg-red-500';
      const percentageOfTop = unitsSold / topSellerUnits;
      if (percentageOfTop > 0.66) return 'bg-green-500';
      if (percentageOfTop > 0.33) return 'bg-yellow-500';
      return 'bg-red-500';
    }


    const summaryItems = [
      { icon: Rocket, label: "Mayor Rotación", value: summary.highestRotationProduct, subValue: `${summary.highestRotationValue}x`, color: "text-green-600" },
      { icon: Banknote, label: "Más Rentable", value: summary.mostProfitableProduct, subValue: formatCurrency(summary.mostProfitableValue), color: "text-blue-600" },
      { icon: Turtle, label: "Más Lento", value: summary.slowestRotationProduct, subValue: `${summary.slowestRotationValue}x`, color: "text-red-600" },
      { icon: Warehouse, label: "Exceso de Stock", value: summary.excessStockProduct, subValue: `${summary.excessStockDays} días`, color: "text-amber-600" },
    ];
    
    const recommendationIcons = {
        opportunity: { icon: ThumbsUp, color: "text-green-600", bg: "bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800" },
        risk: { icon: AlertCircle, color: "text-red-600", bg: "bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800" },
        optimization: { icon: Coins, color: "text-blue-600", bg: "bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800" },
    };

    const renderTrend = (trend: number) => {
      const isPositive = trend > 0;
      const isNegative = trend < 0;
      const TrendIcon = isPositive ? TrendingUp : TrendingDown;
      const color = isPositive ? "text-green-600" : isNegative ? "text-red-600" : "text-muted-foreground";

      return (
        <div className={cn("text-center font-semibold flex items-center justify-center gap-1 py-1", color)}>
          {!isFinite(trend) || Math.abs(trend) < 0.01 ? (
            <span className="text-muted-foreground">0%</span>
          ) : (
            <>
              <TrendIcon size={16} />
              {trend.toFixed(0)}%
            </>
          )}
        </div>
      );
    };

    return (
        <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between">
                <CardTitle>Productos por Rotación</CardTitle>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      Vistas Rápidas
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setSortKey('default')}>Ver Todos (por Rotación)</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSortKey('grossMargin')}>🏆 Los Más Rentables</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSortKey('unitsSold')}>🚀 Los Más Vendidos</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSortKey('slowest')}>🐌 Los Más Lentos</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSortKey('inventoryDays')}>📦 Con Exceso de Stock</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="overflow-x-auto mt-4">
                  <Table>
                      <TableHeader>
                          <TableRow>
                              <TableHead className="w-[18%] px-2 py-2 text-xs">Producto</TableHead>
                              <TableHead className="w-[5%] text-center px-1 py-2 text-xs">Vend.</TableHead>
                              <TableHead className="w-[10%] text-center px-1 py-2 text-xs">Progreso</TableHead>
                              <TableHead className="w-[10%] text-right px-2 py-2 text-xs">Total S/</TableHead>
                              <TableHead className="w-[8%] text-center px-1 py-2 text-xs">Rotación</TableHead>
                              <TableHead className="w-[10%] text-right px-2 py-2 text-xs">Margen S/</TableHead>
                              <TableHead className="w-[10%] text-center font-semibold px-1 py-2 text-xs">Margen %</TableHead>
                              <TableHead className="w-[10%] text-center px-1 py-2 text-xs">Días Stock</TableHead>
                              <TableHead className="w-[10%] text-center px-2 py-2 text-xs">Tendencia</TableHead>
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {paginatedProducts.map((p: any) => {
                              const progress = topSellerUnits > 0 ? (p.unitsSold / topSellerUnits) * 100 : 0;
                              return (
                                  <TableRow key={p.id}>
                                      <TableCell className="font-medium py-1.5 px-2 text-xs">{p.name}</TableCell>
                                      <TableCell className="text-center py-1.5 px-1 text-xs">{p.unitsSold}</TableCell>
                                      <TableCell className="py-1.5 px-1"><Progress value={progress} indicatorClassName={getProgressColor(p.unitsSold)} /></TableCell>
                                      <TableCell className="text-right py-1.5 px-2 text-xs">{formatCurrency(p.totalRevenue)}</TableCell>
                                      <TableCell className="text-center font-bold py-1.5 px-1 text-sm">{isFinite(p.rotationRate) ? `${p.rotationRate.toFixed(2)}x` : 'N/A'}</TableCell>
                                      <TableCell className={cn("text-right font-medium py-1.5 px-2 text-xs", p.grossMargin >= 0 ? "text-green-600" : "text-red-600")}>{formatCurrency(p.grossMargin)}</TableCell>
                                      <TableCell className={cn("text-center font-bold py-1.5 px-1 text-sm", p.grossMarginPercentage >= 0 ? "text-green-600" : "text-red-600")}>{formatPercentage(p.grossMarginPercentage)}</TableCell>
                                      <TableCell className="text-center py-1.5 px-1 text-sm">{p.inventoryDays}</TableCell>
                                      <TableCell className="px-2 py-1.5 text-xs">{renderTrend(p.trend)}</TableCell>
                                  </TableRow>
                              )
                          })}
                      </TableBody>
                  </Table>
              </div>
              {totalPages > 1 && (
                  <div className="flex items-center justify-end pt-4">
                      <Pagination>
                          <PaginationContent>
                              <PaginationItem>
                                  <PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }} className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''} />
                              </PaginationItem>
                              <PaginationItem><span className="text-sm p-2">{currentPage} de {totalPages}</span></PaginationItem>
                              <PaginationItem>
                                  <PaginationNext href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''} />
                              </PaginationItem>
                          </PaginationContent>
                      </Pagination>
                  </div>
              )}
            </div>
            
            <div>
              <CardTitle>📊 Resumen Ejecutivo</CardTitle>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                  {summaryItems.map(item => (
                    <Card key={item.label}>
                      <CardHeader className="pb-2">
                        <CardDescription className="flex items-center gap-2"><item.icon className={cn("h-4 w-4", item.color)} /> {item.label}</CardDescription>
                      </CardHeader>
                      <CardContent>
                          <p className="font-bold text-lg truncate">{item.value}</p>
                          <p className={cn("text-sm font-semibold", item.color)}>{item.subValue}</p>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            </div>

            <div>
              <CardTitle>🚨 Acciones Recomendadas</CardTitle>
                <div className="space-y-3 mt-4">
                    {recommendations.length > 0 ? recommendations.map((rec: any, index: number) => {
                        const config = recommendationIcons[rec.type as keyof typeof recommendationIcons] || { icon: AlertCircle, color: 'text-gray-600', bg: 'bg-gray-50 border-gray-200' };
                        const Icon = config.icon;
                        return (
                            <Alert key={index} className={cn("flex items-start gap-4 p-4", config.bg)}>
                               <div className={cn("p-2 rounded-full", config.color.replace('text-', 'bg-') + '/20')}>
                                    <Icon className={cn("h-5 w-5", config.color)} />
                               </div>
                               <div className="flex-1">
                                <AlertTitle className="font-bold text-foreground">{rec.title}</AlertTitle>
                                <AlertDescription className="text-muted-foreground">{rec.description}</AlertDescription>
                               </div>
                            </Alert>
                        )
                    }) : (
                        <Alert variant="default" className="flex items-center gap-4 p-4 bg-green-50 border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-800">
                             <div className="p-2 rounded-full bg-green-100 dark:bg-green-900/30">
                                <CheckCircle className="h-5 w-5 text-green-600"/>
                            </div>
                            <div className="flex-1">
                                <AlertTitle className="font-bold text-foreground">¡Todo en Orden!</AlertTitle>
                                <AlertDescription className="text-muted-foreground">No se han detectado oportunidades o riesgos críticos en este momento en base a los datos actuales.</AlertDescription>
                            </div>
                        </Alert>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function DashboardProPage() {
    const [period, setPeriod] = useState<string>('last_30_days');
    const [data, setData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [currentUser, setCurrentUser] = useState<any>(null);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
    const isMobile = useIsMobile();
    
    // State for popover
    const [popoverData, setPopoverData] = useState<any>(null);
    const [popoverPosition, setPopoverPosition] = useState<{ x: number, y: number } | null>(null);
    const popoverRef = React.useRef<HTMLDivElement>(null);
    const chartContainerRef = React.useRef<HTMLDivElement>(null);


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
            const result = await getDashboardData(dateRange, newPeriod, tiendaIdNum);
            setData(result);
        } catch (e: any) {
            setError(e.message || "Ocurrió un error al generar el dashboard.");
        } finally {
            setIsLoading(false);
        }
    }, []);
    
    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            const user = JSON.parse(storedUser);
            setCurrentUser(user);
            if (user.role === 'Colaborador' && user.tienda_id) {
                setSelectedBranchId(user.tienda_id.toString());
            } else {
              setPeriod('last_30_days');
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
    }, [period, selectedBranchId, currentUser, handleGenerateReport]);

    const onBranchChange = (branchId: string) => {
        setSelectedBranchId(branchId);
    };
    
    const totalTopProductSales = useMemo(() => {
      if (!data?.charts?.topProducts) return 0;
      return data.charts.topProducts.reduce((acc: number, cat: { value: number }) => acc + cat.value, 0);
    }, [data]);
    
    const monthlyTickInterval = useMemo(() => {
      if (!data?.charts?.byCategoryByMonth?.data) return 0;
      const dataLength = data.charts.byCategoryByMonth.data.length;
      return isMobile 
        ? Math.max(0, Math.floor(dataLength / 4) -1)
        : (dataLength > 10 ? Math.floor(dataLength / 10) : 0);
    }, [data, isMobile]);

    const handleBarClick = (barData: any, event: React.MouseEvent<SVGElement>) => {
        if (!barData || !barData.activeLabel) {
            setPopoverPosition(null);
            return;
        }

        const chartContainer = chartContainerRef.current;
        if (!chartContainer) return;

        const containerRect = chartContainer.getBoundingClientRect();
        const activeLabel = barData.activeLabel;
        const monthData = data.charts.byCategoryByMonth.data.find((d: any) => d.name === activeLabel);

        if (!monthData) {
            setPopoverPosition(null);
            return;
        }

        const popoverContent = {
            month: activeLabel,
            categories: data.charts.byCategoryByMonth.categories
                .map((catName: string, index: number) => ({
                    name: catName,
                    value: monthData[catName] || 0,
                    color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                    products: (data.charts.byCategory.find((c:any) => c.name === catName)?.products || [])
                }))
                .filter((c: any) => c.value > 0)
                .sort((a:any, b:any) => b.value - a.value),
        };
        
        setPopoverData(popoverContent);

        const popoverWidth = 280; 
        const popoverHeight = 300;
        const gap = 15;
        const midPoint = containerRect.left + containerRect.width / 2;
        let x = event.clientX;

        if (event.clientX < midPoint) {
            x = event.clientX + gap;
        } else {
            x = event.clientX - popoverWidth - gap;
        }
        
        x = Math.max(containerRect.left, Math.min(x, containerRect.right - popoverWidth));
        
        let y = event.clientY;
        y = Math.max(containerRect.top, Math.min(y, containerRect.bottom - popoverHeight));

        setPopoverPosition({ x: x, y: y });
    };

    useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
        if (popoverPosition && popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
          setPopoverPosition(null);
        }
      }
      document.addEventListener("mousedown", handleClickOutside);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }, [popoverPosition]);


    return (
        <div className="relative flex flex-col gap-6 p-4 md:p-8">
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
                        <KpiCard title="Ventas Netas (sin IGV)" value={data.kpis.totalSales} icon={DollarSign} formatFn={formatCurrency} comparisonValue={data.kpis.totalSales_comparison} />
                        <KpiCard title="Ganancia Bruta" value={data.kpis.grossProfit} icon={TrendingUp} formatFn={formatCurrency} comparisonValue={data.kpis.grossProfit_comparison} />
                        <KpiCard title="Ventas Totales (con IGV)" value={data.kpis.totalSalesWithIgv} icon={DollarSign} formatFn={formatCurrency} comparisonValue={data.kpis.totalSalesWithIgv_comparison} />
                        <KpiCard title="Cantidad de productos vendidos" value={data.kpis.totalUnitsSold} icon={ShoppingCart} formatFn={formatUnits} comparisonValue={data.kpis.totalUnitsSold_comparison} />
                    </div>
                    
                    <SalesTrendChart 
                        data={data.charts.trend || []}
                        isLoading={isLoading}
                        dateRange={period} 
                        onTimeRangeChange={setPeriod} 
                    />
                    
                     <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                         <Card className="lg:col-span-1">
                            <CardHeader>
                                <CardTitle>Productos por Ingresos</CardTitle>
                                <CardDescription>Productos con mayores ingresos en el período.</CardDescription>
                            </CardHeader>
                             <CardContent className="flex flex-col items-center">
                                {data.charts.topProducts.length > 0 ? (
                                    <div className="flex flex-col items-center w-full">
                                        <ChartContainer config={{}} className="w-full h-[250px]">
                                            <PieChart>
                                                <Tooltip 
                                                  cursor={{ fill: 'hsl(var(--accent) / 0.2)'}}
                                                  content={<TopProductsTooltip />} 
                                                />
                                                <Pie
                                                    data={data.charts.topProducts.map((p: any) => ({ ...p, allProducts: data.charts.topProducts }))}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius="60%"
                                                    outerRadius="80%"
                                                    paddingAngle={2}
                                                    startAngle={90}
                                                    endAngle={-270}
                                                >
                                                    {data.charts.topProducts.map((entry: any, index: number) => (
                                                        <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} className="stroke-background outline-none ring-0 focus:outline-none" />
                                                    ))}
                                                     <LabelList
                                                        dataKey="name"
                                                        position="outside"
                                                        offset={15}
                                                        className="fill-foreground text-xs"
                                                        formatter={(value: string) => truncateText(value, 15)}
                                                    />
                                                </Pie>
                                                <foreignObject x="50%" y="50%" width="100" height="100" style={{transform: 'translate(-50px, -50px)'}}>
                                                     <div className="w-full h-full flex flex-col items-center justify-center">
                                                          <DonutChartLabel total={totalTopProductSales} />
                                                     </div>
                                                </foreignObject>
                                            </PieChart>
                                        </ChartContainer>
                                        <div className="grid grid-cols-1 gap-2 mx-auto w-full max-w-xs">
                                            <Card>
                                                <CardContent className="flex items-center justify-between p-3">
                                                    <div>
                                                        <p className="text-sm font-medium text-muted-foreground">Pago más Usado</p>
                                                        <p className="text-xl font-bold">{data.kpis.topPaymentMethod}</p>
                                                        <p className="text-xs text-muted-foreground">{data.kpis.totalTransactions} transacciones</p>
                                                    </div>
                                                    <div className="p-3 bg-blue-100 rounded-full">
                                                        <Wallet className="h-6 w-6 text-blue-600" />
                                                    </div>
                                                </CardContent>
                                            </Card>
                                            <Card>
                                                <CardContent className="flex items-center justify-between p-3">
                                                    <div>
                                                        <p className="text-sm font-medium text-muted-foreground">Inventario Actual</p>
                                                        <p className="text-xl font-bold">{data.kpis.productsInStock} <span className="text-sm font-normal text-muted-foreground">productos</span></p>
                                                        <p className="text-xs text-muted-foreground">Valor total: {formatCurrency(data.kpis.inventoryValue)}</p>
                                                    </div>
                                                    <div className="p-3 bg-orange-100 rounded-full">
                                                        <Package className="h-6 w-6 text-orange-500" />
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        </div>
                                         <div className="w-full mt-8" ref={chartContainerRef}>
                                            <div>
                                                <CardTitle>Ventas por Categoría (Mensual)</CardTitle>
                                                <CardDescription>Desglose mensual de ventas por categoría.</CardDescription>
                                            </div>
                                            <div className="mt-4 relative">
                                                {data.charts.byCategoryByMonth?.data && data.charts.byCategoryByMonth.data.length > 0 ? (
                                                <ChartContainer config={{}} className="w-full h-[300px]">
                                                    <BarChart data={data.charts.byCategoryByMonth.data} margin={{ top: 5, right: 0, left: 0, bottom: 5 }} barGap={4} onClick={handleBarClick}>
                                                        <CartesianGrid strokeDasharray="3 3" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={monthlyTickInterval}/>
                                                        <YAxis hide={true} />
                                                        <Tooltip active={false} cursor={{fill: 'hsl(var(--accent) / 0.2)'}} />
                                                        {data.charts.byCategoryByMonth.categories.map((cat: string, index: number) => (
                                                            <Bar key={cat} dataKey={cat} stackId="a" fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
                                                        ))}
                                                    </BarChart>
                                                </ChartContainer>
                                                ) : (
                                                    <div className="h-[300px] flex items-center justify-center text-center text-muted-foreground">No hay datos mensuales por categoría</div>
                                                )}
                                                
                                                {popoverPosition && popoverData && (
                                                    <div
                                                        ref={popoverRef}
                                                        className="fixed z-50 w-[90vw] max-w-[280px] rounded-lg border bg-background/95 p-2 text-popover-foreground shadow-md backdrop-blur-sm animate-in fade-in-0 zoom-in-95"
                                                        style={{
                                                            top: `${popoverPosition.y}px`,
                                                            left: `${popoverPosition.x}px`,
                                                        }}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="relative">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="absolute top-0 right-0 h-7 w-7"
                                                                onClick={() => setPopoverPosition(null)}
                                                            >
                                                                <X className="h-4 w-4" />
                                                            </Button>
                                                            <h4 className="font-semibold capitalize text-sm mb-2 pl-1 pt-1">Ventas de {popoverData.month}</h4>
                                                            <Accordion type="single" collapsible className="w-full">
                                                                {popoverData.categories.map((cat: any, index: number) => (
                                                                    <AccordionItem key={cat.name} value={`item-${index}`} className="border-b-0">
                                                                        <AccordionTrigger className="py-1.5 text-xs hover:no-underline">
                                                                            <div className="flex justify-between items-center w-full pr-2">
                                                                                <div className="flex items-center gap-2">
                                                                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }}></span>
                                                                                <span className="font-normal">{cat.name}</span>
                                                                                </div>
                                                                                <span className="font-semibold text-xs">{formatCurrency(cat.value)}</span>
                                                                            </div>
                                                                        </AccordionTrigger>
                                                                        <AccordionContent className="pb-2 pl-1 pr-1">
                                                                            <Table className="text-xs">
                                                                                <TableHeader>
                                                                                    <TableRow>
                                                                                        <TableHead className="h-auto py-1 font-semibold text-foreground">Producto</TableHead>
                                                                                        <TableHead className="h-auto py-1 text-right font-semibold text-foreground">Venta</TableHead>
                                                                                    </TableRow>
                                                                                </TableHeader>
                                                                                <TableBody>
                                                                                    {cat.products.length > 0 ? cat.products.map((p: any) => (
                                                                                        <TableRow key={p.name}>
                                                                                            <TableCell className="py-1 text-foreground">{truncateText(p.name, 20)}</TableCell>
                                                                                            <TableCell className="text-right py-1 font-semibold text-foreground">{formatCurrency(p.revenue)}</TableCell>
                                                                                        </TableRow>
                                                                                    )) : (
                                                                                        <TableRow>
                                                                                            <TableCell colSpan={2} className="text-center py-4">No hay productos este mes.</TableCell>
                                                                                        </TableRow>
                                                                                    )}
                                                                                </TableBody>
                                                                            </Table>
                                                                        </AccordionContent>
                                                                    </AccordionItem>
                                                                ))}
                                                            </Accordion>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="h-[350px] flex items-center justify-center text-center text-muted-foreground">No hay datos de categorías</div>
                                )}
                            </CardContent>
                        </Card>
                        <Card className="lg:col-span-2 p-6">
                             <RotationAnalysis analysis={data.charts.rotationAnalysis} isLoading={isLoading} />
                        </Card>
                    </div>

                </div>
            )}
        </div>
    );
}
