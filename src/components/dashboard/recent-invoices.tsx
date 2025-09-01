
'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileText, CheckCircle, AlertCircle, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { supabaseClient } from '@/lib/supabaseClient';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useToast } from '@/hooks/use-toast';

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    async function fetchInvoices() {
      setLoading(true);
      setError(null);
      try {
        const { data, error: supabaseError } = await supabaseClient
          .from('FACTURACION SUNAT')
          .select('id, fecha_emision, cliente_nombre, serie_correlativo, total, forma_pago, sunat_success, tipo_comprobante, pdf_url, xml_request_base64, sunat_cdr_zip_base64')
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

  const PdfIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 8.5V20.5C20 21.6046 19.1046 22.5 18 22.5H6C4.89543 22.5 4 21.6046 4 20.5V3.5C4 2.39543 4.89543 1.5 6 1.5H13.5L20 8.5Z" stroke="#D93025" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M8 14H10.5C11.6046 14 12.5 14.8954 12.5 16C12.5 17.1046 11.6046 18 10.5 18H8V14Z" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 18V14H16V18" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 16H14" stroke="#D93025" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <text x="6.5" y="21" fill="black" fontSize="5" fontWeight="bold">PDF</text>
    </svg>
  );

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
                  <TableHead className="text-center">PDF</TableHead>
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
                        <Button 
                          size="icon" 
                          variant="ghost" 
                          disabled={!invoice.pdf_url}
                          onClick={() => handleViewPdf(invoice.pdf_url)}
                          title="Ver PDF"
                        >
                          <PdfIcon />
                        </Button>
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
    </>
  );
}
