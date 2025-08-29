
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileArchive, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabaseClient';

interface Invoice {
  id: string;
  fecha_emision: string;
  cliente_nombre: string;
  serie_correlativo: string;
  total: number;
  forma_pago: string;
  sunat_success: boolean;
  tipo_comprobante: string;
  pdf_url: string;
  xml_request_base64: string;
  sunat_cdr_zip_base64: string;
}

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInvoices = async () => {
      setLoading(true);
      const { data: invoicesData, error } = await supabase
        .from('FACTURACION SUNAT')
        .select(`
          id,
          fecha_emision,
          cliente_nombre,
          serie_correlativo,
          total,
          forma_pago,
          sunat_success,
          tipo_comprobante,
          pdf_url,
          xml_request_base64,
          sunat_cdr_zip_base64
        `)
        .order('fecha_emision', { ascending: false })
        .limit(5);

      if (error) {
        console.error('Error fetching invoices:', error);
        setInvoices([]);
        setLoading(false);
        return;
      }
      
      const invoicesWithSignedUrls = await Promise.all(
        invoicesData.map(async (invoice) => {
          if (!invoice.pdf_url) {
            return { ...invoice, signed_pdf_url: '' };
          }
          
          const filePath = new URL(invoice.pdf_url).pathname.split('/public/facturacion-sunat/')[1];

          if (!filePath) {
             return { ...invoice, signed_pdf_url: '' };
          }

          const { data, error: urlError } = await supabase
            .storage
            .from('facturacion-sunat')
            .createSignedUrl(filePath, 60); // 60 segundos de validez

          if (urlError) {
            console.error('Error creating signed URL:', urlError);
            return { ...invoice, signed_pdf_url: '' };
          }
          
          return { ...invoice, signed_pdf_url: data.signedUrl };
        })
      );
      
      setInvoices(invoicesWithSignedUrls as any);
      setLoading(false);
    };

    fetchInvoices();
  }, []);

  const handleDownload = (base64: string, fileName: string, contentType: string) => {
    if(!base64) return;
    const linkSource = `data:${contentType};base64,${base64}`;
    const downloadLink = document.createElement("a");
    downloadLink.href = linkSource;
    downloadLink.download = fileName;
    downloadLink.click();
  };

  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return format(date, 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  }

  const renderSkeleton = () => (
    Array.from({ length: 5 }).map((_, index) => (
      <TableRow key={index}>
        <TableCell><Skeleton className="h-4 w-[80px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[150px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[100px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[70px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[90px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[90px]" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
      </TableRow>
    ))
  );

  return (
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
              <TableHead>PDF</TableHead>
              <TableHead>XML</TableHead>
              <TableHead>CDR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? renderSkeleton() : (
              invoices.length > 0 ? invoices.map((invoice: any) => (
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
                  <TableCell>
                    <a 
                      href={`https://docs.google.com/gview?url=${encodeURIComponent(invoice.signed_pdf_url)}&embedded=true`}
                      target="_blank" 
                      rel="noopener noreferrer"
                      className={!invoice.signed_pdf_url ? 'pointer-events-none opacity-50' : ''}
                    >
                      <Button 
                        size="icon" 
                        variant="ghost" 
                        disabled={!invoice.signed_pdf_url}
                        asChild={!!invoice.signed_pdf_url}
                      >
                        <span className="cursor-pointer">
                          <FileText className="h-4 w-4 text-red-600" />
                        </span>
                      </Button>
                    </a>
                  </TableCell>
                  <TableCell>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      disabled={!invoice.xml_request_base64}
                      onClick={() => handleDownload(invoice.xml_request_base64, `${invoice.serie_correlativo}.xml`, 'application/xml')}
                    >
                      <FileArchive className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button 
                      size="icon" 
                      variant="ghost" 
                      disabled={!invoice.sunat_cdr_zip_base64}
                      onClick={() => handleDownload(invoice.sunat_cdr_zip_base64, `R-${invoice.serie_correlativo}.zip`, 'application/zip')}
                    >
                      <Download className="h-4 w-4 text-green-600" />
                    </Button>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center">
                    No se encontraron comprobantes en Supabase.
                  </TableCell>
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

    