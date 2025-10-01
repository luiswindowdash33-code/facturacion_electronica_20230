
'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Search, Loader2, AlertTriangle, CalendarIcon, DollarSign, CreditCard, Smartphone, ChevronDown, FileMinus, Download } from "lucide-react";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getCashReportByDateRange } from './actions';
import { Badge } from '@/components/ui/badge';
import type { DateRange } from "react-day-picker";
import { Input } from '@/components/ui/input';
import * as XLSX from 'xlsx';


const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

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
  doc_afectado?: string | null;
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
  const [date, setDate] = useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  });
  const [reportSummary, setReportSummary] = useState<SummaryData | null>(null);
  const [detailedInvoices, setDetailedInvoices] = useState<DetailedInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openCollapsible, setOpenCollapsible] = useState<string | null>(null);
  const [tiendaId, setTiendaId] = useState<number | undefined>(undefined);
  const [initialBalance, setInitialBalance] = useState('0');

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        const user = JSON.parse(storedUser);
        if (user.role === 'Colaborador') {
            setTiendaId(user.tienda_id);
        } else {
            setTiendaId(undefined); // Admin
        }
    }
  }, []);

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
      const { data, error: fetchError } = await getCashReportByDateRange({from: date.from, to: date.to}, tiendaId);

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
  
   const handleDownloadExcel = async () => {
    if (!reportSummary) return;

    const { saveAs } = (await import('file-saver'));

    const balance = parseFloat(initialBalance) || 0;
    const cashIncome = reportSummary['Efectivo'] || 0;
    const expectedInCash = balance + cashIncome;
    const cardIncome = reportSummary['Tarjeta'] || 0;
    const digitalIncome = (reportSummary['Yape'] || 0) + (reportSummary['Plin'] || 0);
    const grandTotal = cashIncome + cardIncome + digitalIncome;
    const reportDate = date?.from ? format(date.from, 'dd-MM-yyyy') : 'reporte';
    const filename = `Cierre_Caja_${reportDate}.xlsx`;

    // Section 1: Summary
    const summaryData = [
      ["REPORTE DE CIERRE DE CAJA", date?.from ? format(date.from, "dd/MM/yyyy") : ''],
      [],
      ["RESUMEN DE INGRESOS"],
      ["Saldo Inicial en Efectivo (Sencillo)", balance],
      ["(+) Ingresos en Efectivo", cashIncome],
      ["(=) Total Esperado en Caja", { t:'n', v: expectedInCash, z: '"S/" #,##0.00' }],
      [],
      ["(+) Ingresos con Tarjeta", cardIncome],
      ["(+) Ingresos con Yape/Plin", digitalIncome],
      ["(=) GRAN TOTAL DE VENTAS", { t:'n', v: grandTotal, z: '"S/" #,##0.00' }],
    ];

    // Section 2: Details
    const detailsHeader = ["DETALLE DE COMPROBANTES"];
    const detailsTable = [
      ["Fecha", "Documento", "Cliente", "Total (S/)", "Método de Pago"],
      ...detailedInvoices.map(inv => [
        formatDate(inv.fecha_emision),
        inv.serie_correlativo,
        inv.cliente_nombre,
        inv.total,
        inv.payments.map(p => p.method).join(', ')
      ])
    ];

    // Section 3: Manual Closing
    const closingData = [
        ["CUADRE DE CAJA MANUAL"],
        ["Total Esperado en Caja", { t:'n', v: expectedInCash, z: '"S/" #,##0.00' }],
        ["Dinero Contado Realmente", null],
        ["Diferencia (Sobrante/Faltante)", { f: `B${summaryData.length + 4} - B${summaryData.length + 3}`, z: '"S/" #,##0.00' }],
    ];

    const ws = XLSX.utils.aoa_to_sheet([]);
    
    // Append all sections to the worksheet
    XLSX.utils.sheet_add_aoa(ws, summaryData, { origin: 'A1' });
    const nextRow = summaryData.length + 2;
    XLSX.utils.sheet_add_aoa(ws, [detailsHeader], { origin: `A${nextRow}` });
    XLSX.utils.sheet_add_aoa(ws, detailsTable, { origin: `A${nextRow + 1}` });
    const closingRow = nextRow + detailsTable.length + 2;
    XLSX.utils.sheet_add_aoa(ws, closingData, { origin: `A${closingRow}`});

    // Styling
    ws['!cols'] = [{ wch: 40 }, { wch: 20 }];
    const boldStyle = { font: { bold: true }};
    ws['A1'].s = { font: { bold: true, sz: 16 }};
    ws['A3'].s = boldStyle;
    ws['A6'].s = boldStyle;
    ws['A10'].s = boldStyle;
    ws[`A${nextRow}`].s = boldStyle;
    ws[`A${closingRow}`].s = boldStyle;
    ws[`B4`].s = { numFmt: '"S/" #,##0.00', font: { bold: true } };
    ws[`B5`].s = { numFmt: '"S/" #,##0.00' };
    ws[`B8`].s = { numFmt: '"S/" #,##0.00' };
    ws[`B9`].s = { numFmt: '"S/" #,##0.00' };
    ws[`A${closingRow + 3}`].s = { ...boldStyle, numFmt: '"S/" #,##0.00' };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cierre de Caja");
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' });

    function s2ab(s: any) {
        const buf = new ArrayBuffer(s.length);
        const view = new Uint8Array(buf);
        for (let i = 0; i < s.length; i++) view[i] = s.charCodeAt(i) & 0xFF;
        return buf;
    }

    saveAs(new Blob([s2ab(wbout)], { type: "application/octet-stream" }), filename);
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="grid gap-2">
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
             <div className="grid gap-2">
                <Label htmlFor="initial-balance">Saldo Inicial Efectivo (S/)</Label>
                <Input
                    id="initial-balance"
                    type="number"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    placeholder="Ej: 100.00"
                />
            </div>
            <div className="flex gap-2">
                <Button className="w-full" onClick={handleGenerateReport} disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Generar Reporte
                </Button>
                 <Button className="w-full" onClick={handleDownloadExcel} disabled={!reportSummary || isLoading}>
                    <Download className="mr-2 h-4 w-4" />
                    Excel
                </Button>
            </div>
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
