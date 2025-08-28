
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, CheckCircle, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface Invoice {
  id: string;
  fecha_emision: string;
  cliente_nombre: string;
  serie_correlativo: string;
  total: number;
  estado_pago: 'Pagado' | 'Pendiente' | null;
  sunat_success: boolean;
  pdf_url: string;
  xml_base64: string;
  cdr_zip_base64: string;
  tipo_comprobante: string;
}

export function RecentInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInvoices = async () => {
      setLoading(true);
      // Simplificando la consulta para depuración
      const { data, error } = await supabase
        .from('FACTURACION_SUNAT')
        .select('*')
        .order('fecha_emision', { ascending: false })
        .limit(10);

      if (error) {
        console.error('Error fetching invoices:', error);
      } else if (data) {
        setInvoices(data as Invoice[]);
      }
      setLoading(false);
    };

    fetchInvoices();
  }, []);

  const createDownloadLink = (base64: string, fileName: string, contentType: string) => {
    return `data:${contentType};base64,${base64}`;
  };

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
              <TableHead>Fecha de Emisión</TableHead>
              <TableHead className="w-[350px]">Cliente</TableHead>
              <TableHead>Número</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>PDF</TableHead>
              <TableHead>XML</TableHead>
              <TableHead>CDR</TableHead>
              <TableHead>SUNAT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center">
                  Cargando comprobantes...
                </TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center">
                  No se encontraron comprobantes.
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="py-2">
                     {format(new Date(invoice.fecha_emision), "d 'de' LLLL 'de' yyyy", { locale: es })}
                  </TableCell>
                  <TableCell className="py-2 font-medium">{invoice.cliente_nombre}</TableCell>
                  <TableCell className="py-2">{invoice.serie_correlativo}</TableCell>
                  <TableCell className="py-2">S/ {invoice.total.toFixed(2)}</TableCell>
                  <TableCell className="py-2">
                    {invoice.estado_pago && (
                       <Badge
                        variant={invoice.estado_pago === 'Pagado' ? 'default' : 'secondary'}
                        className={
                          invoice.estado_pago === 'Pagado'
                            ? 'bg-green-500/20 text-green-700 border-green-500/20'
                            : 'bg-yellow-500/20 text-yellow-700 border-yellow-500/20'
                        }
                      >
                        {invoice.estado_pago}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="py-2">
                    <Button asChild size="icon" variant="outline" className="border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-600">
                      <a href={invoice.pdf_url} target="_blank" rel="noopener noreferrer">
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                  </TableCell>
                  <TableCell className="py-2">
                    <Button asChild size="icon" variant="outline" className="border-blue-500/50 text-blue-500 hover:bg-blue-500/10 hover:text-blue-600">
                      <a href={createDownloadLink(invoice.xml_base64, `${invoice.serie_correlativo}.zip`, 'application/zip')} download={`${invoice.serie_correlativo}.zip`}>
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                  </TableCell>
                  <TableCell className="py-2">
                    <Button asChild size="icon" variant="outline" className="border-green-500/50 text-green-500 hover:bg-green-500/10 hover:text-green-600">
                       <a href={createDownloadLink(invoice.cdr_zip_base64, `${invoice.serie_correlativo}-CDR.zip`, 'application/zip')} download={`${invoice.serie_correlativo}-CDR.zip`}>
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                  </TableCell>
                  <TableCell className="py-2">
                    {invoice.sunat_success ? (
                       <Button size="sm" variant="ghost" className="text-green-600 hover:text-green-700 hover:bg-green-500/10 px-2">
                        <CheckCircle className="h-4 w-4 mr-1"/>
                        Aceptado
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" className="text-orange-600 hover:text-orange-700 hover:bg-orange-500/10 px-2">
                        <AlertTriangle className="h-4 w-4 mr-1"/>
                        Pendiente
                      </Button>
                    )}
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
