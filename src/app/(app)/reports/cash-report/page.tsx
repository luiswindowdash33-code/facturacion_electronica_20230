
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
import { Search, Loader2, AlertTriangle, CalendarIcon, DollarSign, CreditCard, Smartphone, ChevronDown, FileMinus } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getCashReportByDateRange } from './actions';
import { Badge } from '@/components/ui/badge';
import type { DateRange } from "react-day-picker";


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
  tipo_comprobante: string;
  doc_afectado?: string;
  motivo_nota_cod?: string;
}

const creditNoteMotives: { [key: string]: string } = {
    '01': 'Anulación de la operación',
    '06': 'Devolución total',
    '07': 'Devolución por ítem',
    '10': 'Otros conceptos',
};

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
  const [date, setDate] = useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  });
  const [reportSummary, setReportSummary] = useState<SummaryData | null>(null);
  const [detailedInvoices, setDetailedInvoices] = useState<DetailedInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openCollapsible, setOpenCollapsible] = useState<string | null>(null);

  const handleGenerateReport = async () => {
    if (!date?.from || !date?.to) {
      setError("Por favor, seleccione un rango de fechas válido.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setReportSummary(null);
    setDetailedInvoices([]);

    try {
      const { data, error: fetchError } = await getCashReportByDateRange({from: date.from, to: date.to});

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
    // For credit notes, total is negative, but we display it as positive for clarity.
    return `S/ ${Math.abs(amount).toFixed(2)}`;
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
        <p className="text-muted-foreground">Consulte los totales de venta por método de pago para un rango de fechas.</p>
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
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (
                      date.to ? (
                        <>
                          {format(date.from, "LLL dd, y", {locale: es})} -{" "}
                          {format(date.to, "LLL dd, y", {locale: es})}
                        </>
                      ) : (
                        format(date.from, "LLL dd, y", {locale: es})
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
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={setDate}
                    locale={es}
                  />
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
                <CardTitle>Resumen de Pagos</CardTitle>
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
                      const isCreditNote = invoice.tipo_comprobante === '07';
                      const isCollapsible = isCreditNote || invoice.payments.length > 1;
                      const isOpen = openCollapsible === invoice.id;

                      return (
                        <React.Fragment key={invoice.id}>
                          <TableRow 
                              className={cn(isOpen && "bg-muted/50", isCollapsible && "cursor-pointer", isCreditNote && "bg-red-50 hover:bg-red-100/60 data-[state=selected]:bg-red-100 text-red-900")}
                              onClick={() => isCollapsible && setOpenCollapsible(isOpen ? null : invoice.id)}
                          >
                              <TableCell className="py-2">
                                {isCollapsible ? (
                                  <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      className="h-8 w-8"
                                  >
                                      <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")}/>
                                  </Button>
                                ) : (
                                  <div className="w-8"></div>
                                )}
                              </TableCell>
                              <TableCell className="py-2">{formatDate(invoice.fecha_emision)}</TableCell>
                              <TableCell className="font-medium py-2 flex items-center gap-2">
                                {isCreditNote && <FileMinus className="h-4 w-4 text-red-500" />}
                                {invoice.serie_correlativo}
                              </TableCell>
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
                              <TableCell className={cn("text-right py-2 font-semibold", isCreditNote && "text-red-600")}>{formatCurrency(invoice.total)}</TableCell>
                          </TableRow>
                          {isCollapsible && isOpen && (
                              <TableRow className={cn("bg-muted/50", isCreditNote && "bg-red-50/50")}>
                                  <TableCell colSpan={6} className="p-0">
                                    <div className="p-4 pl-16 space-y-2">
                                      {isCreditNote ? (
                                        <>
                                          {invoice.doc_afectado && (
                                            <div className="text-sm">
                                              <span className="font-semibold text-foreground">Documento Afectado:</span>
                                              <span className="text-muted-foreground ml-2">{invoice.doc_afectado}</span>
                                            </div>
                                          )}
                                          {invoice.motivo_nota_cod && (
                                            <div className="text-sm">
                                              <span className="font-semibold text-foreground">Motivo:</span>
                                              <span className="text-muted-foreground ml-2">{creditNoteMotives[invoice.motivo_nota_cod] || 'No especificado'}</span>
                                            </div>
                                          )}
                                        </>
                                      ) : (
                                        <>
                                          <h4 className="font-semibold text-foreground">Desglose de Pagos:</h4>
                                          <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                                          {invoice.payments.map((p, index) => (
                                              <li key={index}>
                                              <span className="font-medium text-foreground capitalize">{p.method}:</span> {formatCurrency(p.amount)}
                                              </li>
                                          ))}
                                          </ul>
                                        </>
                                      )}
                                    </div>
                                  </TableCell>
                              </TableRow>
                          )}
                        </React.Fragment>
                      )
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center">
                        No se encontraron comprobantes para el rango de fechas seleccionado.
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
