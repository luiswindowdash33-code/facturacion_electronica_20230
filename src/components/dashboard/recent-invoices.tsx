
'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileText, CheckCircle, AlertCircle, AlertTriangle, Printer, Receipt } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { format } from 'date-fns';
import { supabaseClient } from '@/lib/supabaseClient';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useToast } from '@/hooks/use-toast';
import { TicketDialog } from '@/components/invoices/ticket-dialog';

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const [ticketData, setTicketData] = useState<{ xml: string | null, qr: string | null } | null>(null);

  useEffect(() => {
    async function fetchInvoices() {
      setLoading(true);
      setError(null);
      try {
        const { data, error: supabaseError } = await supabaseClient
          .from('FACTURACION SUNAT')
          .select('id, fecha_emision, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante, pdf_url, xml_request_base64, sunat_cdr_zip_base64, sunat_qr_value')
          .order('fecha_emision', { ascending: false })
          .limit(10);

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
      // Adding timeZone offset to prevent date from changing
      const userTimezoneOffset = date.getTimezoneOffset() * 60000;
      return format(new Date(date.getTime() + userTimezoneOffset), 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  };

  const handleDownloadAsZip = async (content: string | null, baseFileName: string, fileExtension: string, zipFileName: string) => {
     if (typeof content !== 'string' || !content) {
      toast({ variant: 'destructive', title: 'Error de Descarga', description: 'El contenido del archivo no está disponible o es inválido.' });
      console.error("No hay contenido válido para descargar.");
      return;
    }

    try {
      const zip = new JSZip();
      zip.file(`${baseFileName}.${fileExtension}`, content);
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, `${zipFileName}.zip`);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error al Generar ZIP', description: error.message || 'No se pudo crear el archivo.' });
      console.error("Error al crear el archivo zip:", error);
    }
  };

  const handleViewPdf = (pdfUrl: string | null) => {
    if (!pdfUrl) {
      toast({ variant: 'destructive', title: 'Error', description: 'No hay una URL de PDF para mostrar.' });
      return;
    }
    window.open(pdfUrl, '_blank');
  };

  const handleOpenTicket = (invoice: any) => {
    setTicketData({ xml: invoice.xml_request_base64, qr: invoice.sunat_qr_value || null });
  };


  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Comprobantes Recientes</CardTitle>
          <CardDescription>
            Un resumen de tus facturas y boletas más recientes desde Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>F. Emisión</TableHead>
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
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center">
                      Cargando comprobantes...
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
                            <Button size="icon" variant="ghost" disabled={!invoice.pdf_url && !invoice.xml_request_base64}>
                              <Printer className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem disabled={!invoice.pdf_url} onClick={() => handleViewPdf(invoice.pdf_url)}>
                              <FileText className="mr-2 h-4 w-4" />
                              Imprimir A4
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!invoice.xml_request_base64} onClick={() => handleOpenTicket(invoice)}>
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
                          disabled={!invoice.xml_request_base64}
                          onClick={() => handleDownloadAsZip(invoice.xml_request_base64, invoice.serie_correlativo, 'xml', `XML-${invoice.serie_correlativo}`)}
                          title="Descargar XML"
                        >
                          <FileText className="h-4 w-4 text-blue-600" />
                        </Button>
                    </TableCell>
                    <TableCell className="text-center">
                        <Button 
                          size="icon" 
                          variant="ghost" 
                          disabled={!invoice.sunat_cdr_zip_base64}
                          onClick={() => handleDownloadAsZip(invoice.sunat_cdr_zip_base64, `R-${invoice.serie_correlativo}`, 'xml', `CDR-${invoice.serie_correlativo}`)}
                          title="Descargar CDR"
                        >
                          <Download className="h-4 w-4 text-green-600" />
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
          qrValue={ticketData.qr}
        />
      )}
    </>
  );
}
