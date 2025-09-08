
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, Archive, Search, Loader2, CheckCircle, AlertTriangle, Info } from "lucide-react";
import { cn, numberToWords } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { mockInvoices, branchData } from "@/lib/data";
import { supabaseClient } from "@/lib/supabaseClient";
import { Badge } from "@/components/ui/badge";

type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'timeout';

export default function NewCreditNotePage() {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [clientDocType, setClientDocType] = useState('6');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [reason, setReason] = useState({ code: '01', description: 'Anulación de la operación' });
  const [isLoading, setIsLoading] = useState(false);

  const [affectedDocType, setAffectedDocType] = useState('01'); 
  const [affectedDocSerie, setAffectedDocSerie] = useState('F001');
  const [affectedDocCorrelative, setAffectedDocCorrelative] = useState('');
  
  const [serie, setSerie] = useState<string>('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [seriePrefix, setSeriePrefix] = useState('');

  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string} | null>(null);
  const [lastSubmittedCreditNote, setLastSubmittedCreditNote] = useState<{ serie_correlativo: string } | null>(null);
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [printablePdfUrl, setPrintablePdfUrl] = useState<string | null>(null);
  
  const tipoDocCod = '07';

  useEffect(() => {
    setDate(new Date());
  }, []);

  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;
  
  const fetchCorrelative = async () => {
    const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
    const prefix = affectedDocType === '01' ? 'FC' : 'BC';

    const { data, error } = await supabaseClient
        .from('series_correlativos')
        .select('serie, correlativo_actual')
        .eq('tipo_documento', tipoDocCod)
        .eq('serie_prefijo', prefix) 
        .eq('sucursal_id', activeBranchId)
        .single();

    let currentSerie = 1;
    let nextCorrelative = 1;

    if (error && error.code !== 'PGRST116') { // No rows returned
        console.error('Error fetching correlative for NC:', error);
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo obtener el correlativo para la Nota de Crédito.' });
        return;
    }

    if (data) {
        currentSerie = data.serie;
        nextCorrelative = data.correlativo_actual + 1;
    }
    
    setSeriePrefix(prefix);
    setSerie(String(currentSerie).padStart(2, '0'));
    setCorrelative(nextCorrelative);
  };
  
  const updateCorrelative = async (prefix: string) => {
      const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
      const { error } = await supabaseClient.rpc('actualizar_correlativo', {
          p_tipo_documento: tipoDocCod,
          p_serie_prefijo: prefix,
          p_sucursal_id: activeBranchId,
      });

      if (error) {
          console.error("Error al actualizar correlativo de NC:", error);
          toast({ variant: "destructive", title: "Error Crítico", description: "No se pudo actualizar el correlativo de la Nota de Crédito." });
      }
  };

  useEffect(() => {
    fetchCorrelative();
  }, [affectedDocType]);

  const softReset = () => {
    setAffectedDocCorrelative('');
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
  }

  const handleFullReset = () => {
    softReset();
    fetchCorrelative();
    setLastSubmittedCreditNote(null);
    setPollingStatus('idle');
    setPrintablePdfUrl(null);
    setConfirmationData(null);
  }
  
  const handleAffectedDocTypeChange = (value: string) => {
    if (pollingStatus !== 'idle') handleFullReset();
    setAffectedDocType(value);
    setAffectedDocSerie(value === '01' ? 'F001' : 'B001');
    setAffectedDocCorrelative('');
    setClientName('');
    setClientDoc('');
    setItems([]);
  };

  useEffect(() => {
    setIsClient(true);
    setTotalInWords(numberToWords(total));
  }, [total]);
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(prevItems => prevItems.map(item => {
      if (item.id === id) {
        const newItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
           const quantity = parseFloat(String(newItem.quantity) || '0');
           const unitPrice = parseFloat(String(newItem.unitPrice) || '0');
           newItem.total = quantity * unitPrice;
        }
        return newItem;
      }
      return item;
    }));
  };

  const handleItemDelete = (id: string) => {
    setItems(prevItems => prevItems.filter(item => item.id !== id));
  };
  
  const handleSearchInvoice = () => {
    if (pollingStatus !== 'idle') handleFullReset();
    
    const foundInvoice = mockInvoices.find(
      (inv) => inv.serie === affectedDocSerie && inv.correlativo === affectedDocCorrelative
    );

    if (foundInvoice) {
      setClientName(foundInvoice.client.name);
      setClientDoc(foundInvoice.client.doc);
      setClientDocType(foundInvoice.client.tipoDoc);
      
      const itemsWithPrice = foundInvoice.items.map(item => ({
        ...item,
        unitPrice: item.unitPrice, 
      }));
      setItems(itemsWithPrice);

      toast({
        title: 'Comprobante encontrado',
        description: `Se cargaron los datos de la ${affectedDocType === '01' ? 'Factura' : 'Boleta'} ${affectedDocSerie}-${affectedDocCorrelative}.`,
      });
    } else {
      setClientName('');
      setClientDoc('');
      setItems([]);
      toast({
        variant: 'destructive',
        title: 'Comprobante no encontrado',
        description: 'No se encontró un comprobante con la serie y correlativo especificados.',
      });
    }
  };

  useEffect(() => {
    if (!lastSubmittedCreditNote || pollingStatus !== 'polling') {
      return;
    }

    let attempts = 0;
    const maxAttempts = 10;
    const pollInterval = 3000; 

    const intervalId = setInterval(async () => {
      attempts++;
      try {
        const { data, error } = await supabaseClient
          .from('FACTURACION SUNAT')
          .select('sunat_success, pdf_url')
          .eq('serie_correlativo', lastSubmittedCreditNote.serie_correlativo)
          .maybeSingle();

        if (error) {
          console.error("Error polling Supabase:", error.message);
          setPollingStatus('error');
          clearInterval(intervalId);
          return;
        }

        if (data) {
          if (data.sunat_success === true) {
            setPollingStatus('success');
            setPrintablePdfUrl(data.pdf_url);
            clearInterval(intervalId);
            return;
          } else if (data.sunat_success === false) {
            setPollingStatus('error');
            clearInterval(intervalId);
            return;
          }
        }

      } catch (e) {
        console.error("Exception during polling:", e);
        setPollingStatus('error');
        clearInterval(intervalId);
        return;
      }

      if (attempts >= maxAttempts) {
        setPollingStatus('timeout');
        clearInterval(intervalId);
      }
    }, pollInterval);

    return () => clearInterval(intervalId);
  }, [lastSubmittedCreditNote, pollingStatus]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!correlative || !serie) {
        toast({ variant: "destructive", title: "Error", description: "El correlativo no se ha cargado. Por favor, espere." });
        return;
    }
    setIsLoading(true);

    const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
    const companyData = branchData[activeBranchId];
    const fullSerie = `${seriePrefix}${serie}`;

    const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
    const currentCorrelative = String(correlative).padStart(8, '0');
    const documentNumber = `${fullSerie}-${currentCorrelative}`;

    const creditNoteData = {
      ublVersion: "2.1",
      tipoDoc: "07",
      serie: fullSerie,
      correlativo: currentCorrelative,
      fechaEmision: formattedDate,
      tipDocAfectado: affectedDocType,
      numDocfectado: `${affectedDocSerie}-${affectedDocCorrelative}`,
      codMotivo: reason.code,
      desMotivo: reason.description,
      tipoMoneda: "PEN",
      client: {
        tipoDoc: clientDocType,
        numDoc: Number(clientDoc),
        rznSocial: clientName,
        address: {
          direccion: "Direccion cliente",
          provincia: "LIMA",
          departamento: "LIMA",
          distrito: "LIMA",
          ubigueo: "150101"
        }
      },
      company: {
        ruc: Number(companyData.ruc),
        razonSocial: companyData.razonSocial,
        nombreComercial: companyData.razonSocial,
        address: {
          direccion: companyData.address,
          provincia: companyData.province,
          departamento: companyData.department,
          distrito: companyData.district,
          ubigueo: "150101",
        },
      },
      mtoOperGravadas: subTotal,
      mtoIGV: igv,
      totalImpuestos: igv,
      mtoImpVenta: total,
      details: items.map(item => {
        const itemIgv = item.total * 0.18;
        const precioUnitarioConIgv = item.unitPrice * 1.18;
        return {
          codProducto: item.code,
          unidad: "NIU",
          cantidad: item.quantity,
          descripcion: item.description,
          mtoBaseIgv: item.total,
          porcentajeIgv: 18,
          igv: itemIgv,
          tipAfeIgv: 10,
          totalImpuestos: itemIgv,
          mtoValorVenta: item.total,
          mtoValorUnitario: item.unitPrice,
          mtoPrecioUnitario: precioUnitarioConIgv,
        };
      }),
      legends: [{ code: '1000', value: totalInWords }],
    };
    
    try {
        const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL || 'http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';

        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(creditNoteData),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`Error en la API de n8n: ${response.status} ${response.statusText} - ${errorBody}`);
        }
      
        await updateCorrelative(seriePrefix);

        setLastSubmittedCreditNote({ serie_correlativo: documentNumber });
        setPollingStatus('polling');
        setConfirmationData({
            documentNumber,
            documentType: 'Nota de Crédito',
        });
        setIsConfirmationModalOpen(true);
      

    } catch (error: any) {
      console.error("Error al emitir nota de crédito:", error);
      setPollingStatus('error');
      toast({
        variant: "destructive",
        title: "Error al emitir",
        description: error.message || "Ocurrió un error inesperado.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    if (pollingStatus !== 'polling') {
        handleFullReset();
    }
  };
  
  const fullSerie = `${seriePrefix}${serie}`;

  return (
    <>
      <div className="flex flex-col gap-4 p-4 md:p-8">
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
                <BreadcrumbPage>Nota de Crédito</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-3xl font-bold tracking-tight mt-4">Nota de Crédito</h1>
        </header>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="client-name">Cliente</Label>
                    <div className="flex gap-2">
                        <Input 
                          id="client-name" 
                          placeholder="Nombre o Razón Social" 
                          value={clientName}
                          readOnly
                        />
                    </div>
                  </div>
                   <div className="space-y-2">
                      <Label htmlFor="client-doc">RUC/DNI</Label>
                      <div className="flex gap-2">
                        <Input 
                          id="client-doc"
                          placeholder="Número de documento"
                          value={clientDoc}
                          readOnly
                        />
                      </div>
                  </div>
                </div>
              </CardContent>
            </Card>

             <Card>
                <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Documento a Modificar</Label>
                         <div className="flex items-center gap-2">
                            <Select value={affectedDocType} onValueChange={handleAffectedDocTypeChange}>
                                <SelectTrigger className="w-[140px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="01">Factura</SelectItem>
                                    <SelectItem value="03">Boleta</SelectItem>
                                </SelectContent>
                            </Select>
                            <Input className="w-[90px]" value={affectedDocSerie} readOnly />
                            <Input 
                              placeholder="Correlativo" 
                              className="w-[110px]"
                              value={affectedDocCorrelative} 
                              onChange={(e) => {
                                if (pollingStatus !== 'idle') handleFullReset();
                                setAffectedDocCorrelative(e.target.value)
                              }}
                            />
                            <Button type="button" className="px-3" onClick={handleSearchInvoice}>
                                <Search className="h-4 w-4"/>
                            </Button>
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label>Motivo</Label>
                        <Select 
                            value={reason.code} 
                            onValueChange={(value) => {
                                if (pollingStatus !== 'idle') handleFullReset();
                                const newReason = value === '01' 
                                    ? { code: '01', description: 'Anulación de la operación' }
                                    : { code: '07', description: 'Devolución por item' };
                                setReason(newReason);
                            }}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="01">Anulación de la operación</SelectItem>
                                <SelectItem value="07">Devolución por item</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6 space-y-4">
                {items.length > 0 ? (
                  <InvoiceItemsTable 
                    items={items} 
                    onItemChange={handleItemChange}
                    onItemDelete={handleItemDelete}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted rounded-lg p-8 text-center">
                    <Archive className="h-10 w-10 text-muted-foreground" />
                    <p className="mt-4 text-muted-foreground">Busque un comprobante para cargar sus productos.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-2">
                  <Label>Serie y Correlativo</Label>
                  <div className="flex gap-2">
                     <Input className="w-[120px]" value={fullSerie || 'Cargando...'} readOnly />
                     <Input value={correlative !== null ? String(correlative).padStart(8, '0') : '...'} readOnly />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="date">Fecha de Emisión</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant={"outline"}
                        className={cn("w-full justify-start text-left font-normal",!date && "text-muted-foreground")}
                        onClick={() => { if (pollingStatus !== 'idle') handleFullReset(); }}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
                    </PopoverContent>
                  </Popover>
                </div>
                 <div className="space-y-2">
                    <Label>Moneda</Label>
                    <Select defaultValue="PEN" onValueChange={() => { if (pollingStatus !== 'idle') handleFullReset(); }}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="PEN">S/ (Sol)</SelectItem>
                            <SelectItem value="USD">$ (Dólar)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Ope. Gravada:</span>
                    <span>S/ {subTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IGV (18%):</span>
                    <span>S/ {igv.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base">
                    <span>Importe Total:</span>
                    <span>S/ {total.toFixed(2)}</span>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground pt-2">
                  {isClient ? (
                      <>
                        SON: {numberToWords(total)}
                      </>
                    ) : (
                      <>
                        SON:
                        <span className="animate-pulse bg-muted-foreground/20 rounded-md">
                          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                        </span>
                      </>
                  )}
                </div>
                 {pollingStatus !== 'idle' && (
                  <div className="pt-2 text-sm text-center">
                      {pollingStatus === 'polling' && (
                          <div className="flex items-center justify-center text-muted-foreground">
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              <span>Consultando estado SUNAT...</span>
                          </div>
                      )}
                      {pollingStatus === 'success' && (
                           <div className="flex items-center justify-center text-green-600 font-semibold">
                              <CheckCircle className="mr-2 h-4 w-4" />
                              <span>Estado: Aceptado</span>
                          </div>
                      )}
                      {(pollingStatus === 'error' || pollingStatus === 'timeout') && (
                           <div className="flex items-center justify-center text-red-600 font-semibold">
                              <AlertTriangle className="mr-2 h-4 w-4" />
                              <span>Error en la consulta.</span>
                          </div>
                      )}
                  </div>
                )}
              </CardContent>
            </Card>
            <div className="space-y-2">
             <Button type="submit" className="w-full" size="lg" disabled={items.length === 0 || !clientDoc || isLoading || !correlative || pollingStatus !== 'idle'}>
               {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</> : 'Emitir Nota de Crédito'}
             </Button>
             {lastSubmittedCreditNote && (
                <Button 
                    type="button" 
                    variant="outline" 
                    className="w-full" 
                    size="lg"
                    disabled={pollingStatus !== 'success'}
                    onClick={() => printablePdfUrl && window.open(printablePdfUrl, '_blank')}
                >
                  Imprimir
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>

       {confirmationData && (
        <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => {
          if (!isOpen) {
            handleCloseConfirmationModal();
          }
          setIsConfirmationModalOpen(isOpen);
        }}>
            <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
                <DialogHeader className="items-center text-center">
                    <div className="rounded-full bg-blue-100 p-3">
                       <Info className="h-8 w-8 text-blue-500" />
                    </div>
                    <DialogTitle className="text-xl">{confirmationData.documentType} Emitida</DialogTitle>
                </DialogHeader>
                <div className="p-4 space-y-4">
                    <div className="flex justify-between items-center text-lg">
                        <span className="font-medium">{confirmationData.documentType}</span>
                        <Badge variant="secondary">{confirmationData.documentNumber}</Badge>
                    </div>
                    <p className="text-center text-muted-foreground pt-2">
                      El comprobante ha sido enviado para su procesamiento.
                    </p>
                     {pollingStatus !== 'idle' && (
                        <div className="pt-2 text-sm text-center">
                            {pollingStatus === 'polling' && (
                                <div className="flex items-center justify-center text-muted-foreground">
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    <span>Consultando estado SUNAT...</span>
                                </div>
                            )}
                            {pollingStatus === 'success' && (
                                <div className="flex flex-col items-center justify-center text-green-600 font-semibold">
                                    <CheckCircle className="mr-2 h-5 w-5 mb-1" />
                                    <span>¡Aceptado por SUNAT!</span>
                                </div>
                            )}
                             {(pollingStatus === 'error' || pollingStatus === 'timeout') && (
                                <div className="flex flex-col items-center justify-center text-red-600 font-semibold">
                                    <AlertTriangle className="mr-2 h-5 w-5 mb-1" />
                                    <span>Error en la consulta.</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button onClick={handleCloseConfirmationModal} className="w-full">OK</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </>
  );
}

    