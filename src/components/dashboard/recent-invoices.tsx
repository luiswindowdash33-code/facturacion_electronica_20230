
'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, FileArchive, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';

interface Invoice {
  id: string;
  fecha_emision: string | null;
  created_at: string;
  cliente_nombre: string | null;
  serie_correlativo: string;
  subtotal: number | null;
  igv: number | null;
  total: number | null;
  tipo_comprobante: string;
  forma_pago: string;
  sunat_success: boolean;
  pdf_path: string | null;
  pdf_public_url?: string;
  xml_request_base64: string;
  sunat_cdr_zip_base64: string;
}

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchInvoices() {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('FACTURACION SUNAT')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5);

        if (error) {
          throw error;
        }

        if (data) {
          const invoicesWithUrls = data.map((invoice) => {
            let publicUrl = '';
            if (invoice.pdf_path) {
              // This is the correct way to get the public URL synchronously
              const urlData = supabase.storage
                .from('facturacion-sunat')
                .getPublicUrl(invoice.pdf_path);
              publicUrl = urlData.data.publicUrl;
            }
            return { ...invoice, pdf_public_url: publicUrl };
          });
          setInvoices(invoicesWithUrls);
        }
      } catch (error) {
        console.error('Error fetching invoices:', error);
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
      const date = parseISO(dateString);
      return format(date, 'dd/MM/yyyy');
    } catch (error) {
      return dateString.split('T')[0];
    }
  }

  const handleDownload = (base64: string, filename: string) => {
    if (!base64) return;
    const link = document.createElement('a');
    link.href = `data:application/zip;base64,${base64}`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderSkeleton = () => (
    Array.from({ length: 5 }).map((_, index) => (
      <TableRow key={index}>
        <TableCell><Skeleton className="h-4 w-[80px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[150px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[100px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[70px]" /></TableCell>
        <TableCell><Skeleton className="h-4 w-[70px]" /></TableCell>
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
              <TableHead>Subtotal</TableHead>
              <TableHead>IGV</TableHead>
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
              invoices.length > 0 ? invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>{formatDate(invoice.fecha_emision || invoice.created_at)}</TableCell>
                  <TableCell className="font-medium">{invoice.cliente_nombre || 'N/A'}</TableCell>
                  <TableCell>{invoice.serie_correlativo}</TableCell>
                  <TableCell>{formatCurrency(invoice.subtotal)}</TableCell>
                  <TableCell>{formatCurrency(invoice.igv)}</TableCell>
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
                    <Button 
                      asChild
                      size="icon" 
                      variant="ghost" 
                      disabled={!invoice.pdf_public_url}
                    >
                      <a href={invoice.pdf_public_url} target="_blank" rel="noopener noreferrer">
                        <FileText className="h-4 w-4 text-red-600" />
                      </a>
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" disabled={!invoice.xml_request_base64} onClick={() => handleDownload(invoice.xml_request_base64, `XML-${invoice.serie_correlativo}.zip`)}>
                      <FileArchive className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" disabled={!invoice.sunat_cdr_zip_base64} onClick={() => handleDownload(invoice.sunat_cdr_zip_base64, `CDR-${invoice.serie_correlativo}.zip`)}>
                      <Download className="h-4 w-4 text-green-600" />
                    </Button>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={11} className="h-24 text-center">
                    No se encontraron comprobantes.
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
