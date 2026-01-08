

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
import { Search, Loader2, AlertTriangle, CalendarIcon, DollarSign, CreditCard, Smartphone, ChevronDown, FileMinus, FileText, ArrowUpRight, ArrowDownLeft, Store } from "lucide-react";
import { format, formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getCashReportByDateRange } from './actions';
import { Badge } from '@/components/ui/badge';
import type { DateRange } from "react-day-picker";
import { Input } from '@/components/ui/input';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/(app)/empresas/sucursales/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface SummaryData {
    IngresosEfectivo: number;
    SalidasEfectivoNC: number;
    Tarjeta: number;
    Yape: number;
    Plin: number;
    SaldoAFavor: number;
    Anulacion?: number;
    EfectivoNeto: number;
    TarjetaNeto: number;
    YapeNeto: number;
    PlinNeto: number;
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
  EfectivoNeto: DollarSign,
  SalidasEfectivoNC: ArrowDownLeft,
  TarjetaNeto: CreditCard,
  YapeNeto: Smartphone,
  PlinNeto: Smartphone,
  SaldoAFavor: DollarSign,
};

const paymentMethodColors: { [key: string]: string } = {
  EfectivoNeto: 'text-green-600',
  SalidasEfectivoNC: 'text-red-600',
  TarjetaNeto: 'text-blue-600',
  YapeNeto: 'text-purple-600',
  PlinNeto: 'text-sky-600',
  SaldoAFavor: 'text-orange-500'
};

const paymentMethodBadgeColors: { [key: string]: string } = {
  efectivo: 'bg-green-100 text-green-800 border-green-200',
  tarjeta: 'bg-blue-100 text-blue-800 border-blue-200',
  yape: 'bg-purple-100 text-purple-800 border-purple-200',
  plin: 'bg-sky-100 text-sky-800 border-sky-200',
  anulacion: 'bg-gray-200 text-gray-800 border-gray-300',
  'dev. efectivo': 'bg-red-100 text-red-800 border-red-200',
  'dev. yape': 'bg-red-100 text-red-800 border-red-200',
  'dev. plin': 'bg-red-100 text-red-800 border-red-200',
  'dev. tarjeta': 'bg-red-100 text-red-800 border-red-200',
  'saldoafavor': 'bg-orange-100 text-orange-800 border-orange-200',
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
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [initialBalance, setInitialBalance] = useState('0');
  
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const activeBranchName = branches.find(b => b.id.toString() === selectedBranchId)?.name || 'Todas las Tiendas';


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
      const tiendaIdNum = currentUser?.role === 'Administrador' 
        ? (selectedBranchId === 'all' ? undefined : Number(selectedBranchId))
        : currentUser?.tienda_id;
        
      const { data, error: fetchError } = await getCashReportByDateRange({from: date.from, to: date.to}, tiendaIdNum);

      if (fetchError) {
        throw new Error(fetchError);
      }
      
      if (data) {
        setReportSummary(data.summary as SummaryData);
        setDetailedInvoices(data.invoices);
      }

    } catch (e: any) {
      setError(e.message || "Ocurrió un error al generar el reporte.");
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleDownloadPdf = () => {
    if (!reportSummary || !detailedInvoices) return;

    const doc = new jsPDF();
    const balance = parseFloat(initialBalance) || 0;
    const ingresosEfectivo = reportSummary.IngresosEfectivo || 0;
    const salidasEfectivoNC = reportSummary.SalidasEfectivoNC || 0;
    const netoEfectivo = ingresosEfectivo + salidasEfectivoNC;
    const otrosIngresos = (reportSummary.Tarjeta || 0) + (reportSummary.Yape || 0) + (reportSummary.Plin || 0);
    const granTotal = netoEfectivo + otrosIngresos;
    const expectedInCash = balance + netoEfectivo;

    const reportDate = formatInTimeZone(new Date(), 'America/Lima', 'dd/MM/yyyy HH:mm');
    const period = date?.from ? `${format(date.from, 'dd/MM/yyyy')} - ${format(date.to ?? date.from, 'dd/MM/yyyy')}` : 'N/A';
    const storeName = currentUser?.role === 'Administrador' ? activeBranchName : currentUser?.empresas?.name || 'Sin tienda';

    let finalY = 20;

    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("REPORTE DE CIERRE DE CAJA", doc.internal.pageSize.getWidth() / 2, finalY, { align: 'center' });
    finalY += 10;
    
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Tienda: ${storeName}`, 14, finalY);
    doc.text(`Fecha del Reporte: ${reportDate}`, doc.internal.pageSize.getWidth() - 14, finalY, { align: 'right' });
    finalY += 5;
    doc.text(`Período Consultado: ${period}`, 14, finalY);
    finalY += 10;

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("1. RESUMEN DE INGRESOS", 14, finalY);
    finalY += 7;
    autoTable(doc, {
        startY: finalY,
        body: [
            ['(+) Ingresos en Efectivo', `S/ ${ingresosEfectivo.toFixed(2)}`],
            ['(+) Ingresos con Tarjeta', `S/ ${(reportSummary.Tarjeta || 0).toFixed(2)}`],
            ['(+) Ingresos con Yape', `S/ ${(reportSummary.Yape || 0).toFixed(2)}`],
            ['(+) Ingresos con Plin', `S/ ${(reportSummary.Plin || 0).toFixed(2)}`],
            ['(-) Salidas por N.C.', `S/ ${salidasEfectivoNC.toFixed(2)}`],
            [{ content: '(=) GRAN TOTAL DE VENTAS NETAS', styles: { fontStyle: 'bold' } }, { content: `S/ ${granTotal.toFixed(2)}`, styles: { fontStyle: 'bold' } }],
        ],
        theme: 'plain',
        styles: { fontSize: 10, cellPadding: 2, textColor: [0,0,0] },
        columnStyles: { 1: { halign: 'right' } },
    });
    finalY = (doc as any).lastAutoTable.finalY + 10;

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("2. CUADRE DE CAJA EN EFECTIVO", 14, finalY);
    finalY += 7;
    autoTable(doc,{
        startY: finalY,
        body: [
            ['(+) Saldo Inicial (Sencillo)', `S/ ${balance.toFixed(2)}`],
            ['(+) Ingresos en Efectivo del día', `S/ ${ingresosEfectivo.toFixed(2)}`],
            ['(-) Salidas por N.C. en Efectivo', `S/ ${salidasEfectivoNC.toFixed(2)}`],
            [{ content: '(=) Total Esperado en Caja', styles: { fontStyle: 'bold' } }, { content: `S/ ${expectedInCash.toFixed(2)}`, styles: { fontStyle: 'bold' } }],
            ['(-) Dinero Contado Realmente', 'S/ _________________'],
            [{ content: '(=) DIFERENCIA', styles: { fontStyle: 'bold' } }, { content: 'S/ _________________', styles: { fontStyle: 'bold' } }],
        ],
        theme: 'plain',
        styles: { fontSize: 10, cellPadding: 2, textColor: [0,0,0] },
        columnStyles: { 1: { halign: 'right' } },
    });
    finalY = (doc as any).lastAutoTable.finalY + 10;

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("3. DETALLE DE COMPROBANTES", 14, finalY);
    finalY += 7;

    const tableBody = detailedInvoices.map(inv => {
      const isCreditNote = inv.tipo_comprobante === '07';
      let paymentBreakdown = 'Sin Pago';

      if (inv.payments.length > 0) {
        paymentBreakdown = inv.payments.map(p => {
          if (p.method.toLowerCase() === 'anulacion') {
            return `Anulación (Afecta a: ${inv.doc_afectado || 'N/A'})`;
          }
          if (isCreditNote) {
            return `Dev. ${p.method}: S/ ${Math.abs(p.amount).toFixed(2)}`;
          }
          return `${p.method}: S/ ${p.amount.toFixed(2)}`;
        }).join('\n');
      }
        
      const emissionDate = new Date(inv.fecha_emision);
      return [
          formatInTimeZone(emissionDate, 'America/Lima', 'dd/MM/yyyy'),
          formatInTimeZone(emissionDate, 'America/Lima', 'HH:mm:ss'),
          inv.serie_correlativo,
          inv.cliente_nombre,
          `S/ ${inv.total.toFixed(2)}`,
          paymentBreakdown
      ];
    });

    autoTable(doc, {
        startY: finalY,
        head: [['Fecha', 'Hora', 'Documento', 'Cliente', 'Total Factura', 'Desglose de Pago']],
        body: tableBody,
        foot: [
            [{ content: 'Total Ventas Netas:', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } }, { content: `S/ ${granTotal.toFixed(2)}`, styles: { halign: 'right', fontStyle: 'bold' } }, {content: ''}],
        ],
        theme: 'striped',
        headStyles: { fillColor: [22, 22, 22], textColor: 255, fontSize: 10 },
        bodyStyles: { fontSize: 9, cellPadding: 2, textColor: [0,0,0] },
        footStyles: { fontSize: 10, cellPadding: 2, fillColor: [255, 255, 255], textColor: [0,0,0] },
        alternateRowStyles: { fillColor: [242, 242, 242] },
        columnStyles: { 
            4: { halign: 'right' },
            5: { cellWidth: 40 } 
        },
    });

    const filename = `Cierre_Caja_${format(new Date(), 'yyyy-MM-dd')}.pdf`;
    doc.save(filename);
  };
  
  const totalGeneral = reportSummary ? (reportSummary.EfectivoNeto + reportSummary.TarjetaNeto + reportSummary.YapeNeto + reportSummary.PlinNeto) : 0;
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
        const date = new Date(dateString);
        return formatInTimeZone(date, 'America/Lima', 'dd/MM/yyyy HH:mm');
    } catch (error) {
      return dateString;
    }
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${Math.abs(amount).toFixed(2)}`;
  };


  const getPaymentBadge = (payment: PaymentDetail, isCreditNote: boolean) => {
    let label = payment.method;
    let variantKey = payment.method.toLowerCase().replace(/\s+/g, '');

    if (isCreditNote && label.toLowerCase() !== 'anulacion') {
      label = `Dev. ${payment.method}`;
      variantKey = `dev. ${payment.method.toLowerCase()}`;
    }
    
    return (
      <Badge key={`${label}-${payment.amount}`} variant="outline" className={cn("font-normal", paymentMethodBadgeColors[variantKey] || '')}>
        {label}
      </Badge>
    );
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <header>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink>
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

      <Card className="bg-slate-900">
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="grid gap-2 lg:col-span-1">
              <Label htmlFor="date" className="text-white">Rango de Fechas</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal bg-slate-800 border-slate-700 text-white hover:bg-slate-700 hover:text-white",
                      !date && "text-slate-400"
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
             <div className="grid gap-2 lg:col-span-1">
                <Label htmlFor="initial-balance" className="text-white">Saldo Inicial Efectivo (S/)</Label>
                <Input
                    id="initial-balance"
                    type="number"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    placeholder="Ej: 100.00"
                    className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-400"
                />
            </div>
            {currentUser?.role === 'Administrador' && (
                <div className="grid gap-2 lg:col-span-1">
                    <Label htmlFor="branch-select" className="text-white flex items-center gap-2"><Store className="h-4 w-4"/> Tienda</Label>
                    <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                        <SelectTrigger id="branch-select" className="bg-slate-800 border-slate-700 text-white">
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
            <div className="flex gap-2 lg:col-span-1">
                <Button className="w-full" onClick={handleGenerateReport} disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Generar
                </Button>
                 <Button className="w-full" variant="secondary" onClick={handleDownloadPdf} disabled={!reportSummary || isLoading}>
                    <FileText className="mr-2 h-4 w-4" />
                    PDF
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <StatCard title="Efectivo Neto" icon={paymentMethodIcons.EfectivoNeto} value={`S/ ${(reportSummary.EfectivoNeto || 0).toFixed(2)}`} className={paymentMethodColors.EfectivoNeto} />
                <StatCard title="Salidas por N.C." icon={paymentMethodIcons.SalidasEfectivoNC} value={`S/ ${(reportSummary.SalidasEfectivoNC || 0).toFixed(2)}`} className={paymentMethodColors.SalidasEfectivoNC} />
                <StatCard title="Tarjeta Neto" icon={paymentMethodIcons.TarjetaNeto} value={`S/ ${(reportSummary.TarjetaNeto || 0).toFixed(2)}`} className={paymentMethodColors.TarjetaNeto} />
                <StatCard title="Yape Neto" icon={paymentMethodIcons.YapeNeto} value={`S/ ${(reportSummary.YapeNeto || 0).toFixed(2)}`} className={paymentMethodColors.YapeNeto} />
                <StatCard title="Plin Neto" icon={paymentMethodIcons.PlinNeto} value={`S/ ${(reportSummary.PlinNeto || 0).toFixed(2)}`} className={paymentMethodColors.PlinNeto} />
                 <StatCard title="Saldo a Favor (NC)" icon={paymentMethodIcons.SaldoAFavor} value={`S/ ${Math.abs(reportSummary.SaldoAFavor || 0).toFixed(2)}`} className={paymentMethodColors.SaldoAFavor} />
                <Card className="sm:col-span-2 lg:col-span-3 xl:col-span-5 bg-primary/10 border-primary">
                   <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-primary">Total General Neto</CardTitle>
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
                      const isAnulacion = invoice.payments.some(p => p.method.toLowerCase() === 'anulacion');
                      const isCollapsible = isCreditNote || invoice.payments.length > 1;
                      const isOpen = openCollapsible === invoice.id;

                      return (
                        <React.Fragment key={invoice.id}>
                          <TableRow 
                              className={cn(
                                "transition-colors", 
                                isOpen && "bg-muted/50", 
                                isCollapsible && "cursor-pointer", 
                                isCreditNote && !isAnulacion && "bg-red-50 hover:bg-red-100/60 data-[state=selected]:bg-red-100 text-red-900 dark:bg-red-900/20 dark:hover:bg-red-900/30 dark:data-[state=selected]:bg-red-900/30 dark:text-red-200", 
                                isAnulacion && "bg-gray-100 hover:bg-gray-200/60 dark:bg-gray-800 dark:hover:bg-gray-700"
                              )}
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
                                    {invoice.payments.length > 0 
                                      ? invoice.payments.map((p) => getPaymentBadge(p, isCreditNote)) 
                                      : <Badge variant="secondary">Sin Pago</Badge>
                                    }
                                </div>
                              </TableCell>
                              <TableCell className={cn("text-right py-2 font-semibold", isCreditNote && "text-red-600 dark:text-red-400")}>{ isCreditNote && '-'}{formatCurrency(invoice.total)}</TableCell>
                          </TableRow>
                          {isCollapsible && isOpen && (
                              <TableRow className={cn(
                                "bg-muted/50 dark:bg-muted/20", 
                                isCreditNote && !isAnulacion && "bg-red-50/50 dark:bg-red-900/10", 
                                isAnulacion && "bg-gray-100/80 dark:bg-gray-800/50"
                              )}>
                                  <TableCell colSpan={6} className="p-0">
                                    <div className="p-4 pl-16 space-y-2">
                                      {isCreditNote ? (
                                        <div className="text-sm">
                                          <span className="font-semibold text-foreground">Documento Afectado:</span>
                                          <span className="text-muted-foreground ml-2">{invoice.doc_afectado || 'N/A'}</span>
                                        </div>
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
        <CardTitle className={cn("text-sm font-medium")}>{title}</CardTitle>
        <Icon className={cn("h-4 w-4 text-muted-foreground", className)} />
      </CardHeader>
      <CardContent>
        <div className={cn("text-2xl font-bold", className)}>{value}</div>
      </CardContent>
    </Card>
  );
}
