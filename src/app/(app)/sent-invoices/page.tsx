
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Download, CheckCircle, AlertTriangle, Loader, RefreshCw, FileCode } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface SunatResponse {
  success: boolean;
  cdrZip: string;
  cdrResponse: {
    id: string;
    code: string;
    description: string;
    notes: string[];
  };
}

interface InvoiceExecution {
  id: string;
  startedAt: string;
  stoppedAt: string;
  mode: string;
  workflowId: string;
  data: {
    body: {
      sunatResponse?: SunatResponse;
      serie?: string;
      correlativo?: string;
      tipoDoc?: string;
    }
  }
}

const getDocumentType = (typeCode?: string) => {
  switch(typeCode) {
    case '01': return 'Factura';
    case '03': return 'Boleta';
    case '07': return 'N. Crédito';
    case '08': return 'N. Débito';
    default: return 'Comprobante';
  }
}

export default function SentInvoicesPage() {
  const [executions, setExecutions] = useState<InvoiceExecution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchExecutions = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Usamos el webhook de n8n para obtener las ejecuciones
      const N8N_EXECUTIONS_URL = 'http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392/executions';
      const response = await fetch(N8N_EXECUTIONS_URL);
      
      if (!response.ok) {
        throw new Error('No se pudo conectar con el webhook de n8n. Asegúrate de que esté activo y accesible.');
      }
      const data = await response.json();
      setExecutions(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExecutions();
  }, []);
  
  const downloadCdr = (base64Cdr: string, fileName: string) => {
    if (!base64Cdr) {
      alert('No hay CDR disponible para descargar.');
      return;
    }
    const linkSource = `data:application/zip;base64,${base64Cdr}`;
    const downloadLink = document.createElement("a");
    downloadLink.href = linkSource;
    downloadLink.download = fileName;
    downloadLink.click();
  };


  const getStatusBadge = (response?: SunatResponse) => {
    if (!response) {
      return <Badge variant="destructive">Error</Badge>;
    }
    if (response.success) {
      return (
        <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
          <CheckCircle className="h-4 w-4 mr-1" />
          Aceptado
        </Badge>
      );
    }
    return (
      <Badge variant="destructive">
        <AlertTriangle className="h-4 w-4 mr-1" />
        Rechazado
      </Badge>
    );
  };

  return (
    <div className="flex flex-col gap-8 p-4 md:p-8">
      <header className="flex items-center justify-between">
        <div>
            <h1 className="text-3xl font-bold tracking-tight">Comprobantes Enviados</h1>
            <p className="text-muted-foreground">Historial de envíos a SUNAT desde n8n.</p>
        </div>
        <Button onClick={fetchExecutions} disabled={isLoading}>
            {isLoading ? <Loader className="animate-spin mr-2"/> : <RefreshCw className="mr-2"/>}
            Actualizar
        </Button>
      </header>

      <Card>
        <CardContent className="p-6">
          {isLoading && <div className="text-center p-8">Cargando historial...</div>}
          {error && <div className="text-center p-8 text-destructive">{error}</div>}
          {!isLoading && !error && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha de Envío</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead>Estado SUNAT</TableHead>
                  <TableHead>Descripción</TableHead>
                  <TableHead className="text-center">Descargas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {executions.map((exec) => {
                  const sunatResponse = exec.data.body.sunatResponse;
                  const serie = exec.data.body.serie || 'N/A';
                  const correlativo = exec.data.body.correlativo || 'N/A';
                  const fileName = `CDR-${serie}-${correlativo}.zip`;

                  return (
                    <TableRow key={exec.id}>
                      <TableCell>{format(new Date(exec.startedAt), 'dd/MM/yyyy HH:mm:ss', { locale: es })}</TableCell>
                      <TableCell className="font-medium">{getDocumentType(exec.data.body.tipoDoc)}</TableCell>
                      <TableCell>{`${serie}-${correlativo}`}</TableCell>
                      <TableCell>{getStatusBadge(sunatResponse)}</TableCell>
                      <TableCell className="max-w-xs truncate">{sunatResponse?.cdrResponse.description || 'Sin respuesta'}</TableCell>
                      <TableCell className="text-center">
                          {sunatResponse?.cdrZip && (
                              <Button 
                                  size="icon" 
                                  variant="outline"
                                  onClick={() => downloadCdr(sunatResponse.cdrZip, fileName)}
                              >
                                  <FileCode className="h-4 w-4"/>
                                  <span className="sr-only">Descargar CDR ZIP</span>
                              </Button>
                          )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
