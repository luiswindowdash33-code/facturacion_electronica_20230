
'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, CalendarIcon, DollarSign, CreditCard, Smartphone, ChevronDown } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getDailyCashReport } from './actions';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface SummaryData {
    [key: string]: number;
}

interface PaymentDetail {
  method: string;
  amount: number;
}

interface DetailedInvoice {
  id: string;
  fecha_emision: string;
  serie_correlativo: string;
  cliente_nombre: string;
  total: number;
  payments: PaymentDetail[];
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

const paymentMethodBadgeColors: { [key: string]: string } = {
  efectivo: 'bg-green-100 text-green-800 border-green-200',
  tarjeta: 'bg-blue-100 text-blue-800 border-blue-200',
  yape: 'bg-purple-100 text-purple-800 border-purple-200',
  plin: 'bg-sky-100 text-sky-800 border-sky-200',
};

export default function CashReportPage() {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [reportSummary, setReportSummary] = useState<SummaryData | null>(null);
  const [detailedInvoices, setDetailedInvoices] = useState<DetailedInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openCollapsible, setOpenCollapsible] = useState<string | null>(null);

  const handleGenerateReport = async () => {
    if (!date) {
      setError("Por favor, seleccione una fecha.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setReportSummary(null);
    setDetailedInvoices([]);

    try {
      const { data, error: fetchError } = await getDailyCashReport(date);

      if (fetchError) {
        throw new Error(fetchError);
      }
      
      if (data) {
        setReportSummary(data.summary);
        setDetailedInvoices(data.invoices);
      }

    } catch (e: any) {
      setError(e.message || "Ocurrió un error al generar el reporte.");
    } finally {
      setIsLoading(false);
    }
  };

  const totalGeneral = reportSummary ? Object.values(reportSummary).reduce((sum, amount) => sum + amount, 0) : 0;
  const orderedPaymentMethods = ['Efectivo', 'Tarjeta', 'Yape', 'Plin'];
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      const userTimezoneOffset = date.getTimezoneOffset() * 60000;
      return format(new Date(date.getTime() + userTimezoneOffset), 'dd/MM/yyyy HH:mm');
    } catch (error) {
      return dateString;
    }
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };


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

      {reportSummary && !isLoading && (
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
                    value={`S/ ${(reportSummary[method] || 0).toFixed(2)}`}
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

          <Card>
            <CardHeader>
              <CardTitle>Detalle de Comprobantes</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-px"></TableHead>
                    <TableHead>F. Emisión</TableHead>
                    <TableHead>Documento</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Métodos de Pago</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detailedInvoices.length > 0 ? (
                    detailedInvoices.map((invoice) => {
                      const isCollapsible = invoice.payments.length > 1;
                      const isOpen = openCollapsible === invoice.id;
                      return (
                         <Collapsible asChild key={invoice.id} open={isOpen} onOpenChange={() => isCollapsible && setOpenCollapsible(isOpen ? null : invoice.id)}>
                            <React.Fragment>
                              <CollapsibleTrigger asChild>
                                <TableRow className={cn("data-[state=open]:bg-muted/50", isCollapsible && "cursor-pointer")}>
                                  <TableCell className="py-2">
                                     {isCollapsible && (
                                        <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")}/>
                                     )}
                                  </TableCell>
                                  <TableCell className="py-2">{formatDate(invoice.fecha_emision)}</TableCell>
                                  <TableCell className="font-medium py-2">{invoice.serie_correlativo}</TableCell>
                                  <TableCell className="py-2">{invoice.cliente_nombre}</TableCell>
                                  <TableCell className="py-2">
                                    <div className="flex flex-wrap gap-1">
                                      {invoice.payments.map((p, index) => (
                                        <Badge key={index} variant="outline" className={cn("font-normal", paymentMethodBadgeColors[p.method.toLowerCase()] || '')}>
                                          {p.method}
                                        </Badge>
                                      ))}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right py-2">{formatCurrency(invoice.total)}</TableCell>
                                </TableRow>
                              </CollapsibleTrigger>
                              {isCollapsible && (
                                <CollapsibleContent asChild>
                                  <tr className="bg-muted/50">
                                    <TableCell colSpan={6} className="p-0">
                                      <div className="p-4 pl-12">
                                        <h4 className="font-semibold mb-2">Desglose de Pagos:</h4>
                                        <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                                          {invoice.payments.map((p, index) => (
                                            <li key={index}>
                                              <span className="font-medium text-foreground">{p.method}:</span> {formatCurrency(p.amount)}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    </TableCell>
                                  </tr>
                                </CollapsibleContent>
                              )}
                            </React.Fragment>
                         </Collapsible>
                      )
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center">
                        No se encontraron comprobantes para la fecha seleccionada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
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

    