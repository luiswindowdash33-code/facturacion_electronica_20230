
'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, MoreVertical, FileText, FileArchive, CheckCircle, AlertCircle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';

interface Invoice {
  id: string;
  fechaEmision: string;
  client: { rznSocial: string, numDoc: string };
  serie: string;
  correlativo: string;
  tipoDoc: string;
  mtoOperGravadas: number;
  mtoIGV: number;
  mtoImpVenta: number;
  estado_pago: string;
  sunat_success: boolean;
  pdf_url?: string;
  xml_base64?: string;
  cdr_zip_base64?: string;
}

function downloadBase64File(base64Data: string, fileName: string, contentType: string) {
    const linkSource = `data:${contentType};base64,${base64Data}`;
    const downloadLink = document.createElement("a");
    downloadLink.href = linkSource;
    downloadLink.download = fileName;
    downloadLink.click();
}

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInvoices = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('FACTURACION_SUNAT')
        .select(`
          id,
          fechaEmision,
          client,
          serie,
          correlativo,
          tipoDoc,
          mtoOperGravadas,
          mtoIGV,
          mtoImpVenta,
          estado_pago,
          sunat_success,
          pdf_url,
          xml_base64,
          cdr_zip_base64
        `)
        .order('fechaEmision', { ascending: false })
        .limit(10);

      if (error) {
        console.error('Error fetching invoices:', error);
        setInvoices([]);
      } else {
        setInvoices((data as Invoice[]) || []);
      }
      setLoading(false);
    };

    fetchInvoices();
  }, []);

  const handleDownloadXML = (invoice: Invoice) => {
    if (invoice.xml_base64) {
      downloadBase64File(invoice.xml_base64, `${invoice.serie}-${invoice.correlativo}.zip`, 'application/zip');
    }
  };
  
  const handleDownloadCDR = (invoice: Invoice) => {
    if (invoice.cdr_zip_base64) {
      downloadBase64File(invoice.cdr_zip_base64, `CDR-${invoice.serie}-${invoice.correlativo}.zip`, 'application/zip');
    }
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return '-';
    try {
        return format(new Date(dateString), 'dd/MM/yyyy');
    } catch(e) {
        return dateString.split('T')[0];
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comprobantes Recientes</CardTitle>
        <CardDescription>
          Un resumen de tus facturas y boletas más recientes.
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
              <TableHead>Estado Pago</TableHead>
              <TableHead>Estado SUNAT</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : invoices.length === 0 ? (
                <TableRow>
                    <TableCell colSpan={9} className="text-center h-24">
                        No se encontraron comprobantes.
                    </TableCell>
                </TableRow>
            ) : (
              invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>{formatDate(invoice.fechaEmision)}</TableCell>
                  <TableCell className="font-medium">{invoice.client?.rznSocial || 'N/A'}</TableCell>
                  <TableCell>{`${invoice.serie}-${invoice.correlativo}`}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoOperGravadas)}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoIGV)}</TableCell>
                  <TableCell>{formatCurrency(invoice.mtoImpVenta)}</TableCell>
                  <TableCell>
                    {invoice.tipoDoc !== '07' && (
                       <Badge variant={invoice.estado_pago === 'Pagado' ? 'default' : 'secondary'} className={invoice.estado_pago === 'Pagado' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'}>
                        {invoice.estado_pago || 'Pendiente'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={invoice.sunat_success ? 'default' : 'destructive'} className={invoice.sunat_success ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                       {invoice.sunat_success ? <CheckCircle className="h-3 w-3 mr-1"/> : <AlertCircle className="h-3 w-3 mr-1"/>}
                       {invoice.sunat_success ? 'Aceptado' : 'Rechazado'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost">
                                <MoreVertical className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem disabled={!invoice.pdf_url} onSelect={() => invoice.pdf_url && window.open(invoice.pdf_url, '_blank')}>
                                <FileText className="mr-2 h-4 w-4" />
                                Ver PDF
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!invoice.xml_base64} onSelect={() => handleDownloadXML(invoice)}>
                                <FileArchive className="mr-2 h-4 w-4" />
                                Descargar XML
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!invoice.cdr_zip_base64} onSelect={() => handleDownloadCDR(invoice)}>
                                <Download className="mr-2 h-4 w-4" />
                                Descargar CDR
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
