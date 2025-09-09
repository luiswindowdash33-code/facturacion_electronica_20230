
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, CalendarIcon, DollarSign, CreditCard, Smartphone } from "lucide-react";
import { format, startOfDay, endOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getDailyCashReport } from './actions';

interface ReportData {
    [key: string]: number;
}

const paymentMethodIcons: { [key: string]: React.ElementType } = {
  Efectivo: DollarSign,
  Tarjeta: CreditCard,
  Yape: Smartphone,
  Plin: Smartphone,
};

const paymentMethodColors: { [key: string]: string } = {
  Efectivo: 'text-green-600',
  Tarjeta: 'text-blue-600',
  Yape: 'text-purple-600',
  Plin: 'text-sky-600',
};

export default function CashReportPage() {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateReport = async () => {
    if (!date) {
      setError("Por favor, seleccione una fecha.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setReportData(null);

    try {
      const { data, error: fetchError } = await getDailyCashReport(date);

      if (fetchError) {
        throw new Error(fetchError);
      }

      setReportData(data);
    } catch (e: any) {
      setError(e.message || "Ocurrió un error al generar el reporte.");
    } finally {
      setIsLoading(false);
    }
  };

  const totalGeneral = reportData ? Object.values(reportData).reduce((sum, amount) => sum + amount, 0) : 0;
  const orderedPaymentMethods = ['Efectivo', 'Tarjeta', 'Yape', 'Plin'];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <header>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Reporte de Caja</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Reporte de Caja</h1>
        <p className="text-muted-foreground">Consulte los totales de venta por método de pago para una fecha específica.</p>
      </header>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row items-end gap-4">
            <div className="flex-1 w-full space-y-2">
              <Label htmlFor="date">Fecha del Reporte</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant={"outline"}
                    className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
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
            <p className="mt-4 text-lg font-semibold">Generando reporte...</p>
            <p className="text-muted-foreground">Consultando los registros, por favor espere.</p>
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
        <>
          <Card>
             <CardHeader>
                <CardTitle>Resumen de Pagos para el {date ? format(date, "d 'de' MMMM 'de' yyyy", { locale: es }) : ''}</CardTitle>
              </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {orderedPaymentMethods.map(method => (
                  <StatCard
                    key={method}
                    title={method}
                    icon={paymentMethodIcons[method] || DollarSign}
                    value={`S/ ${(reportData[method] || 0).toFixed(2)}`}
                    className={paymentMethodColors[method]}
                  />
                ))}
                <Card className="sm:col-span-2 lg:col-span-1 bg-primary/10 border-primary">
                   <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-primary">Total General</CardTitle>
                    <DollarSign className="h-4 w-4 text-primary" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-primary">S/ {totalGeneral.toFixed(2)}</div>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>
        </>
      )}

    </div>
  );
}

function StatCard({ title, icon: Icon, value, className }: { title: string; icon: React.ElementType; value: string; className?: string; }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={cn("text-sm font-medium", className)}>{title}</CardTitle>
        <Icon className={cn("h-4 w-4 text-muted-foreground", className)} />
      </CardHeader>
      <CardContent>
        <div className={cn("text-2xl font-bold", className)}>{value}</div>
      </CardContent>
    </Card>
  );
}
