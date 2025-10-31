
'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileText, CheckCircle, AlertCircle, AlertTriangle, Printer, Receipt, Loader2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { format } from 'date-fns';
import { supabaseClient } from '@/lib/supabaseClient';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useToast } from '@/hooks/use-toast';
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import { cn } from '@/lib/utils';
import { getSunatConfig } from '@/app/(app)/empresas/configuracion-sunat/actions';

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

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const [ticketData, setTicketData] = useState<{ xml: string | null } | null>(null);
  const [invoicePrintData, setInvoicePrintData] = useState<{ xml: string | null, logo: string | null } | null>(null);
  const [isFetchingPrintData, setIsFetchingPrintData] = useState<number | null>(null);

  useEffect(() => {
    async function fetchInvoices() {
      setLoading(true);
      setError(null);
      try {
        let branchPrefix: string | undefined = undefined;
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
          const user = JSON.parse(storedUser);
          if (user.role === 'Colaborador' && user.empresas?.serie_prefijo) {
            branchPrefix = user.empresas.serie_prefijo;
          }
        }

        let query = supabaseClient
          .from('FACTURACION_SUNAT')
          .select('id, fecha_emision, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante')
          .order('fecha_emision', { ascending: false })
          .limit(10);
        
        if (branchPrefix) {
            const facturaPrefix = `F${branchPrefix}`;
            const boletaPrefix = `B${branchPrefix}`;
            const ncFacturaPrefix = `FF${branchPrefix}`;
            const ncBoletaPrefix = `BB${branchPrefix}`;
            query = query.or(`serie_correlativo.ilike.${facturaPrefix}%,serie_correlativo.ilike.${boletaPrefix}%,serie_correlativo.ilike.${ncFacturaPrefix}%,serie_correlativo.ilike.${ncBoletaPrefix}%`);
        }

        const { data, error: supabaseError } = await query;

        if (supabaseError) {
          console.error('Supabase error:', supabaseError);
          setError(`Error: ${supabaseError.message}. Revisa los permisos (RLS) de la tabla.`);
          setInvoices([]);
        } else {
          setInvoices(data || []);
        }

      } catch (e: any) {
        console.error('Error fetching invoices:', e);
        setError(`Error de Conexión: ${e.message}`);
        setInvoices([]);
      } finally {
        setLoading(false);
      }
    }
    fetchInvoices();
  }, []);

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
                toast({ variant: 'destructive', title: 'Error de Descarga', description: 'El contenido del CDR (zip) no está disponible.' });
                return;
            }
            const byteCharacters = atob(content);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const zipBlob = new Blob([byteArray], { type: 'application/zip' });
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
      <Card>
        <CardHeader className="bg-slate-900 text-white">
          <CardTitle>Comprobantes Recientes</CardTitle>
          <CardDescription className="text-slate-300">
            Un resumen de tus facturas y boletas más recientes desde Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-blue-600 hover:bg-blue-700">
                  <TableHead className="text-white">F. Emisión</TableHead>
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
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center">
                      <Loader2 className="h-6 w-6 animate-spin mx-auto"/>
                    </TableCell>
                  </TableRow>
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center text-red-600">
                      <div className="flex flex-col items-center gap-2">
                        <AlertTriangle className="h-6 w-6" />
                        <p className="font-semibold">Error al Cargar Datos</p>
                        <p className="text-sm text-muted-foreground">{error}</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : invoices.length > 0 ? invoices.map((invoice: any) => (
                  <TableRow key={invoice.id}>
                    <TableCell>{formatDate(invoice.fecha_emision)}</TableCell>
                    <TableCell className="font-medium">{invoice.cliente_nombre || 'N/A'}</TableCell>
                    <TableCell>{invoice.serie_correlativo}</TableCell>
                    <TableCell>{formatCurrency(invoice.total)}</TableCell>
                    <TableCell>
                      { invoice.tipo_comprobante !== '07' &&
                        <Badge variant={invoice.forma_pago === 'Contado' ? 'default' : 'secondary'} className={cn(
                          invoice.forma_pago === 'Contado' ? 'bg-orange-600 text-white' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20',
                          'border-transparent'
                        )}>
                          {invoice.forma_pago === 'Contado' ? 'Pagado' : 'Pendiente'}
                        </Badge>
                      }
                    </TableCell>
                    <TableCell>
                      <Badge variant={invoice.sunat_success ? 'default' : 'destructive'} className={cn(
                        invoice.sunat_success ? 'bg-green-600 text-white' : 'bg-red-500/20 text-red-700 border-red-500/20',
                        'border-transparent'
                      )}>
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
                          {isFetchingPrintData === invoice.id ? <Loader2 className="h-4 w-4 animate-spin"/> : <FileText className="h-4 w-4 text-blue-600" />}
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
                          {isFetchingPrintData === invoice.id ? <Loader2 className="h-4 w-4 animate-spin"/> : <Download className="h-4 w-4 text-green-600" />}
                        </Button>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center">
                      No se encontraron comprobantes.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
        </CardContent>
      </Card>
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
