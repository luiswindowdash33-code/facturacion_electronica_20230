
'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Search, Loader2, AlertTriangle, Download, FileText, CheckCircle, AlertCircle, Printer, Receipt } from "lucide-react";
import { findInvoices } from '../actions';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { TicketDialog } from '@/components/invoices/ticket-dialog';


async function getInvoicePrintData(invoiceId: number) {
  try {
    const { data, error } = await supabaseClient
      .from('FACTURACION SUNAT')
      .select('xml_request_base64, sunat_cdr_zip_base64, sunat_qr_value, serie_correlativo')
      .eq('id', invoiceId)
      .single();

    if (error) {
      console.error('Error fetching print data:', error);
      throw error;
    }
    return { data };
  } catch (error: any) {
    return { error: `Ocurrió un error en el servidor: ${error.message}` };
  }
}
import { supabaseClient } from '@/lib/supabaseClient';


const PdfIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 8.5V20.5C20 21.6046 19.1046 22.5 18 22.5H6C4.89543 22.5 4 21.6046 4 20.5V3.5C4 2.39543 4.89543 1.5 6 1.5H13.5L20 8.5Z" stroke="#D93025" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M8 14H10.5C11.6046 14 12.5 14.8954 12.5 16C12.5 17.1046 11.6046 18 10.5 18H8V14Z" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 18V14H16V18" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 16H14" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <text x="6.5" y="21" fill="black" fontSize="5" fontWeight="bold">PDF</text>
    </svg>
);


export default function ConsultasPage() {
  const { toast } = useToast();
  const [ruc, setRuc] = useState('');
  const [serieCorrelativo, setSerieCorrelativo] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [ticketData, setTicketData] = useState<{ xml: string | null, qr: string | null } | null>(null);
  const [isFetchingPrintData, setIsFetchingPrintData] = useState<number | null>(null);

  const handleSearch = async () => {
    if (!ruc && !serieCorrelativo) {
      toast({
        variant: 'destructive',
        title: 'Error de Búsqueda',
        description: 'Por favor, ingrese un RUC/DNI o una Serie y Correlativo.',
      });
      return;
    }

    setIsLoading(true);
    setError(null);
    setSearched(true);

    const { data, error: fetchError } = await findInvoices({ ruc, serieCorrelativo });

    if (fetchError) {
      setError(fetchError.message);
      setResults([]);
    } else {
      setResults(data || []);
    }

    setIsLoading(false);
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      const userTimezoneOffset = date.getTimezoneOffset() * 60000;
      return format(new Date(date.getTime() + userTimezoneOffset), 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  };

  const handleDownloadAction = async (invoiceId: number, type: 'xml' | 'cdr') => {
    setIsFetchingPrintData(invoiceId);
    try {
      const { data, error } = await getInvoicePrintData(invoiceId);
      if (error) throw new Error(error.toString());

      const content = type === 'xml' ? data.xml_request_base64 : data.sunat_cdr_zip_base64;
      const baseFileName = data.serie_correlativo;
      const fileExtension = type === 'cdr' ? 'zip' : 'xml';
      const zipFileName = `${type.toUpperCase()}-${baseFileName}`;

      if (typeof content !== 'string' || !content) {
        toast({ variant: 'destructive', title: 'Error de Descarga', description: 'El contenido del archivo no está disponible o es inválido.' });
        return;
      }
      
      const byteCharacters = atob(content);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], {type: fileExtension === 'zip' ? 'application/zip' : 'application/xml'});

      if (fileExtension === 'zip') {
        saveAs(blob, `${zipFileName}.zip`);
      } else {
         const zip = new JSZip();
         zip.file(`${baseFileName}.xml`, blob);
         const zipBlob = await zip.generateAsync({ type: 'blob' });
         saveAs(zipBlob, `${zipFileName}.zip`);
      }

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error al Obtener Datos', description: error.message });
    } finally {
      setIsFetchingPrintData(null);
    }
  };


  const handleViewPdf = (pdfUrl: string | null) => {
    if (!pdfUrl) {
      toast({ variant: 'destructive', title: 'Error', description: 'No hay una URL de PDF para mostrar.' });
      return;
    }
    window.open(pdfUrl, '_blank');
  };
  
  const handleOpenTicket = async (invoiceId: number) => {
    setIsFetchingPrintData(invoiceId);
    try {
      const { data, error } = await getInvoicePrintData(invoiceId);
      if (error) throw new Error(error.toString());
      setTicketData({ xml: data.xml_request_base64, qr: data.sunat_qr_value || null });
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
                <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/invoices">Comprobantes</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Consultas</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-3xl font-bold tracking-tight mt-4">Consulta de Comprobantes</h1>
          <p className="text-muted-foreground">Busque comprobantes por RUC/DNI del cliente o por número de documento.</p>
        </header>

        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="ruc">RUC / DNI Cliente</Label>
                <Input id="ruc" placeholder="Ingrese el RUC o DNI" value={ruc} onChange={(e) => setRuc(e.target.value)} />
              </div>
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="serie-correlativo">Serie y Correlativo</Label>
                <Input id="serie-correlativo" placeholder="Ej: F001-123" value={serieCorrelativo} onChange={(e) => setSerieCorrelativo(e.target.value)} />
              </div>
              <div className="md:col-span-1">
                <Button className="w-full" onClick={handleSearch} disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Buscar
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>F. Emisión</TableHead>
                    <TableHead>RUC</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Documento</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>PAGO</TableHead>
                    <TableHead>SUNAT</TableHead>
                    <TableHead className="text-center">Imprimir</TableHead>
                    <TableHead className="text-center">XML</TableHead>
                    <TableHead className="text-center">CDR</TableHead>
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
                              <DropdownMenuItem disabled={!invoice.pdf_url} onClick={() => handleViewPdf(invoice.pdf_url)}>
                                <FileText className="mr-2 h-4 w-4" />
                                Imprimir A4
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleOpenTicket(invoice.id)}>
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
                        <p className="text-muted-foreground">Ingrese un RUC/DNI o número de documento para empezar.</p>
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
          qrValue={ticketData.qr}
        />
      )}
    </>
  );
}
