'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Search, Loader2, AlertTriangle, Download, FileText, CheckCircle, AlertCircle, Printer, Receipt, CalendarIcon, X, FileDown } from "lucide-react";
import { findInvoices, findInvoicesWithDetails } from '../actions';
import { useToast } from '@/hooks/use-toast';
import { format, formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import { supabaseClient } from '@/lib/supabaseClient';
import { getSunatConfig } from '@/app/app/empresas/configuracion-sunat/actions';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import type { DateRange } from "react-day-picker";
import * as XLSX from 'xlsx';


const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

async function getInvoicePrintData(invoiceId: number) {
  try {
    const [invoiceResult, configResult] = await Promise.all([
        supabaseClient
            .from('FACTURACION_SUNAT')
            .select('xml_request_base64, sunat_cdr_zip_base64, serie_correlativo')
            .eq('id', invoiceId)
            .single(),
        getSunatConfig()
    ]);
    
    const { data: invoiceData, error: invoiceError } = invoiceResult;
    if (invoiceError) throw new Error(`Error al obtener comprobante: ${invoiceError.message}`);

    const { data: configData, error: configError } = configResult;
    if (configError) console.warn("No se pudo cargar la configuración de SUNAT para el logo:", configError);

    return { 
        data: {
            ...invoiceData,
            logo_base64: configData?.logo_base64 || null
        }
    };
  } catch (error: any) {
    console.error('Error fetching print data:', error);
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}

export default function ConsultasPage() {
  const { toast } = useToast();
  const [ruc, setRuc] = useState('');
  const [serieCorrelativo, setSerieCorrelativo] = useState('');
  const [date, setDate] = useState<DateRange | undefined>();
  const [results, setResults] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  
  const [ticketData, setTicketData] = useState<{ xml: string | null } | null>(null);
  const [invoicePrintData, setInvoicePrintData] = useState<{ xml: string | null, logo: string | null } | null>(null);
  
  const [isFetchingPrintData, setIsFetchingPrintData] = useState<number | null>(null);
  const [branchPrefix, setBranchPrefix] = useState<string | undefined>(undefined);

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        const user = JSON.parse(storedUser);
        if (user.role === 'Colaborador' && user.empresas?.serie_prefijo) {
            setBranchPrefix(user.empresas.serie_prefijo);
        }
    }
  }, []);

  const handleSearch = async () => {
    if (!ruc && !serieCorrelativo && !date) {
      toast({
        variant: 'destructive',
        title: 'Error de Búsqueda',
        description: 'Por favor, ingrese al menos un criterio de búsqueda (RUC, Serie o Fecha).',
      });
      return;
    }

    setIsLoading(true);
    setError(null);
    setSearched(true);

    const { data, error: fetchError } = await findInvoices({ ruc, serieCorrelativo, dateRange: date });

    if (fetchError) {
      setError(fetchError.message);
      setResults([]);
    } else {
      let filteredData = data || [];
      if(branchPrefix) {
        const facturaPrefix = `F${branchPrefix}`;
        const boletaPrefix = `B${branchPrefix}`;
        const ncFacturaPrefix = `FF${branchPrefix}`;
        const ncBoletaPrefix = `BB${branchPrefix}`;
        filteredData = filteredData.filter(inv => 
            inv.serie_correlativo.startsWith(facturaPrefix) ||
            inv.serie_correlativo.startsWith(boletaPrefix) ||
            inv.serie_correlativo.startsWith(ncFacturaPrefix) ||
            inv.serie_correlativo.startsWith(ncBoletaPrefix)
        );
      }
      setResults(filteredData);
    }

    setIsLoading(false);
  };

  const handleExportExcel = async () => {
    if (!ruc && !serieCorrelativo && !date) {
        toast({ variant: 'destructive', title: 'Error', description: 'Por favor, aplique filtros antes de exportar.' });
        return;
    }

    setIsExporting(true);
    try {
        const { data, error: fetchError } = await findInvoicesWithDetails({ ruc, serieCorrelativo, dateRange: date });
        
        if (fetchError) throw new Error(fetchError);
        if (!data || data.length === 0) {
            toast({ variant: 'destructive', title: 'Sin datos', description: 'No hay registros detallados para los filtros seleccionados.' });
            return;
        }

        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Detalle Comprobantes");
        
        // Estilos básicos de columnas (se agregaron 2 columnas nuevas)
        const wscols = [
            {wch: 12}, {wch: 10}, {wch: 15}, {wch: 15}, {wch: 40}, // A-E
            {wch: 15}, {wch: 15}, {wch: 15}, // F-H
            {wch: 15}, {wch: 40}, // I-J
            {wch: 10}, {wch: 12}, // K-L
            {wch: 15}, {wch: 15}, // SUBTOTAL PROD, IGV PROD (M-N)
            {wch: 15} // TOTAL LINEA (O)
        ];
        worksheet['!cols'] = wscols;

        XLSX.writeFile(workbook, `Detalle_Ventas_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
        toast({ title: 'Éxito', description: 'Reporte Excel generado correctamente.' });

    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error al Exportar', description: e.message });
    } finally {
        setIsExporting(false);
    }
  };

  const handleClear = () => {
    setRuc('');
    setSerieCorrelativo('');
    setDate(undefined);
    setResults([]);
    setSearched(false);
    setError(null);
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return formatInTimeZone(date, 'America/Lima', 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  };

  const handleDownloadAction = async (invoiceId: number, type: 'xml' | 'cdr') => {
    setIsFetchingPrintData(invoiceId);
    try {
        const { data, error } = await getInvoicePrintData(invoiceId);
        if (error) throw new Error(error.toString());

        const baseFileName = data.serie_correlativo;
        
        if (type === 'xml') {
            const content = data.xml_request_base64;
             if (typeof content !== 'string' || !content) {
                toast({ variant: 'destructive', title: 'Error de Descarga', description: 'El contenido del XML no está disponible.' });
                return;
            }
            const xmlBlob = new Blob([content], { type: 'application/xml;charset=utf-8' });
            const zip = new JSZip();
            zip.file(`${baseFileName}.xml`, xmlBlob);
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            saveAs(zipBlob, `XML-${baseFileName}.zip`);
        } else { // CDR
            const content = data.sunat_cdr_zip_base64;
            if (typeof content !== 'string' || !content) {
                toast({ variant: 'destructive', title: 'Error de Descarga', description: 'El contenido del CDR no está disponible.' });
                return;
            }

            // TRATAR COMO TEXTO PLANO XML (IGUAL QUE EL REQUEST)
            const xmlBlob = new Blob([content], { type: 'application/xml;charset=utf-8' });
            const zip = new JSZip();
            // Los CDR de SUNAT usualmente se nombran con R- al principio
            zip.file(`R-${baseFileName}.xml`, xmlBlob);
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            saveAs(zipBlob, `CDR-${baseFileName}.zip`);
        }

    } catch (error: any) {
        console.error('Download error:', error);
        toast({ variant: 'destructive', title: 'Error al Obtener Datos', description: error.message });
    } finally {
        setIsFetchingPrintData(null);
    }
};

  const handleOpenPrintModal = async (invoiceId: number, type: 'a4' | 'ticket') => {
    setIsFetchingPrintData(invoiceId);
    try {
      const { data, error } = await getInvoicePrintData(invoiceId);
      if (error) throw new Error(error.toString());
      if (type === 'a4') {
        setInvoicePrintData({ xml: data.xml_request_base64, logo: data.logo_base64 });
      } else {
        setTicketData({ xml: data.xml_request_base64 });
      }
    } catch (error: any) {
       toast({ variant: 'destructive', title: 'Error al Obtener Datos', description: error.message });
    } finally {
       setIsFetchingPrintData(null);
    }
  };

  const isLoadingAction = (invoiceId: number) => isFetchingPrintData === invoiceId;


  return (
    <>
      <div className="flex flex-col gap-6 p-4 md:p-8">
        <header>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/app/invoices">Comprobantes</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Consultas</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-3xl font-bold tracking-tight mt-4">Consulta de Comprobantes</h1>
          <p className="text-muted-foreground">Busque comprobantes por RUC/DNI, número de documento o rango de fechas.</p>
        </header>

        <Card className="bg-slate-900">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-end gap-4">
              <div className="w-full space-y-2">
                <Label htmlFor="ruc" className="text-white">RUC / DNI Cliente</Label>
                <Input id="ruc" placeholder="Ingrese el RUC o DNI" value={ruc} onChange={(e) => setRuc(e.target.value)} className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-400" />
              </div>
              <div className="w-full space-y-2">
                <Label htmlFor="serie-correlativo" className="text-white">Serie y Correlativo</Label>
                <Input id="serie-correlativo" placeholder="Ej: F001-123" value={serieCorrelativo} onChange={(e) => setSerieCorrelativo(e.target.value)} className="bg-slate-800 border-slate-700 text-white placeholder:text-slate-400" />
              </div>
              <div className="w-full space-y-2">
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
                      numberOfMonths={2}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex justify-end gap-2 w-full md:w-auto">
                <Button onClick={handleSearch} disabled={isLoading} className="flex-shrink-0">
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Buscar
                </Button>
                <Button variant="secondary" onClick={handleExportExcel} disabled={isLoading || isExporting} className="flex-shrink-0">
                  {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                  Excel Detallado
                </Button>
                <Button variant="destructive" onClick={handleClear} disabled={isLoading} className="flex-shrink-0">
                  <X className="mr-2 h-4 w-4" />
                  Limpiar
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-blue-600 hover:bg-blue-700">
                    <TableHead className="text-white">F. Emisión</TableHead>
                    <TableHead className="text-white">RUC</TableHead>
                    <TableHead className="text-white">Cliente</TableHead>
                    <TableHead className="text-white">Documento</TableHead>
                    <TableHead className="text-white">Total</TableHead>
                    <TableHead className="text-white">PAGO</TableHead>
                    <TableHead className="text-white">SUNAT</TableHead>
                    <TableHead className="text-center text-white">Imprimir</TableHead>
                    <TableHead className="text-center text-white">XML</TableHead>
                    <TableHead className="text-center text-white">CDR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Buscando comprobantes...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-48 text-center text-red-600">
                        <div className="flex flex-col items-center gap-2">
                          <AlertTriangle className="h-8 w-8" />
                          <p className="font-semibold">Error en la Búsqueda</p>
                          <p className="text-sm text-muted-foreground">{error}</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : searched && results.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-48 text-center">
                        <p className="font-semibold">No se encontraron resultados</p>
                        <p className="text-muted-foreground">Pruebe con otros criterios de búsqueda.</p>
                      </TableCell>
                    </TableRow>
                  ) : results.length > 0 ? (
                    results.map((invoice: any) => (
                    <TableRow key={invoice.id}>
                      <TableCell>{formatDate(invoice.fecha_emision)}</TableCell>
                      <TableCell>{invoice.Ruc}</TableCell>
                      <TableCell className="font-medium">{invoice.cliente_nombre || 'N/A'}</TableCell>
                      <TableCell>{invoice.serie_correlativo}</TableCell>
                      <TableCell>{formatCurrency(invoice.total)}</TableCell>
                      <TableCell>
                        { invoice.tipo_comprobante !== '07' &&
                          <Badge variant={invoice.forma_pago === 'Contado' ? 'default' : 'secondary'} className={invoice.forma_pago === 'Contado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}>
                            {invoice.forma_pago === 'Contado' ? 'Pagado' : 'Pendiente'}
                          </Badge>
                        }
                      </TableCell>
                      <TableCell>
                        <Badge variant={invoice.sunat_success ? 'default' : 'destructive'} className={invoice.sunat_success ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                            {invoice.sunat_success ? <CheckCircle className="h-3 w-3 mr-1"/> : <AlertCircle className="h-3 w-3 mr-1"/>}
                            {invoice.sunat_success ? 'Aceptado' : 'Error'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" disabled={isLoadingAction(invoice.id)}>
                                {isLoadingAction(invoice.id) ? <Loader2 className="h-4 w-4 animate-spin"/> : <Printer className="h-4 w-4" />}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => handleOpenPrintModal(invoice.id, 'a4')}>
                                <FileText className="mr-2 h-4 w-4" />
                                Imprimir A4
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleOpenPrintModal(invoice.id, 'ticket')}>
                                <Receipt className="mr-2 h-4 w-4" />
                                Imprimir Ticket
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                      </TableCell>
                      <TableCell className="text-center">
                          <Button 
                            size="icon" 
                            variant="ghost" 
                            disabled={isLoadingAction(invoice.id)}
                            onClick={() => handleDownloadAction(invoice.id, 'xml')}
                            title="Descargar XML"
                          >
                             {isLoadingAction(invoice.id) ? <Loader2 className="h-4 w-4 animate-spin"/> : <FileText className="h-4 w-4 text-blue-600" />}
                          </Button>
                      </TableCell>
                      <TableCell className="text-center">
                          <Button 
                            size="icon" 
                            variant="ghost" 
                            disabled={!invoice.sunat_success || isLoadingAction(invoice.id)}
                            onClick={() => handleDownloadAction(invoice.id, 'cdr')}
                            title="Descargar CDR"
                          >
                            {isLoadingAction(invoice.id) ? <Loader2 className="h-4 w-4 animate-spin"/> : <Download className="h-4 w-4 text-green-600" />}
                          </Button>
                      </TableCell>
                    </TableRow>
                  ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={10} className="h-48 text-center">
                        <p className="font-semibold">Realice una búsqueda</p>
                        <p className="text-muted-foreground">Ingrese un criterio de búsqueda para empezar.</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
          </CardContent>
        </Card>
      </div>
      {ticketData && (
        <TicketDialog
          isOpen={!!ticketData}
          onClose={() => setTicketData(null)}
          xmlBase64={ticketData.xml}
        />
      )}
      {invoicePrintData && (
        <InvoiceDialog
          isOpen={!!invoicePrintData}
          onClose={() => setInvoicePrintData(null)}
          xmlBase64={invoicePrintData.xml}
          logoBase64={invoicePrintData.logo}
        />
      )}
    </>
  );
}
