
'use client';

import * as React from 'react';
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Archive, PlusCircle, Search, Info, CalendarIcon, CheckCircle, Loader2, AlertTriangle, Printer, Receipt, FileText } from "lucide-react";
import { cn, numberToWords } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ClientForm } from "@/components/clients/client-form";
import { ProductSelect } from "@/components/invoices/product-select";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { clients, branchData } from "@/lib/data";
import { Badge } from "../ui/badge";
import { supabaseClient } from "@/lib/supabaseClient";
import Image from 'next/image';
import { TicketDialog } from './ticket-dialog';

const products = [
    { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', category: 'Lacteos', price: 90.00 },
    { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', category: 'Bebidas', price: 60.00 },
    { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', category: 'Limpieza', price: 60.00 },
    { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', category: 'Abarrotes', price: 90.00 },
    { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', category: 'Carnes', price: 80.00 },
];

interface InvoiceFormProps {
  type: 'factura' | 'boleta';
}

type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'timeout';

const paymentMethods = [
  { id: 'Yape', label: 'Yape', type: 'image', source: 'https://cambiafx.pe/api/payment-methods/media/3c896ce1-8501-4db4-9e37-09b27d00762d.png' },
  { id: 'Plin', label: 'Plin', type: 'image', source: 'https://cambiafx.pe/api/payment-methods/media/44b58013-3e3d-464b-9645-b45da6af3e19.png' },
  { id: 'Efectivo', label: 'Efectivo', type: 'image', source: 'https://www.footloose.pe/arquivos/ids/1369652/pago-efectivo.svg' },
  { id: 'Tarjeta', label: 'Tarjeta', type: 'image', source: 'https://www.rextie.com/assets/images/auth/new-register/visa.svg' },
];

async function updateCorrelative(tipo_documento: string, serie_prefijo: string, sucursal_id: string) {
    try {
        const { error: rpcError } = await supabaseClient.rpc('actualizar_correlativo', {
            p_tipo_documento: tipo_documento,
            p_serie_prefijo: serie_prefijo,
            p_sucursal_id: sucursal_id,
        });

        if (rpcError) {
            throw new Error(`Error al actualizar correlativo: ${rpcError.message}`);
        }
        return { success: true };
    } catch (error: any) {
        console.error("Error al actualizar correlativo en Supabase:", error);
        throw new Error(`Error al actualizar correlativo: ${error.message}`);
    }
}


export function InvoiceForm({ type }: InvoiceFormProps) {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string} | null>(null);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [totalInWords, setTotalInWords] = useState('');
  const [isClient, setIsClient] = useState(false);
  
  const [serie, setSerie] = useState<string>('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [seriePrefix, setSeriePrefix] = useState('');
  
  const [clientDocType, setClientDocType] = useState(type === 'factura' ? '6' : '1');
  const [isLoading, setIsLoading] = useState(false);
  
  const [selectedPayments, setSelectedPayments] = useState<string[]>(['Efectivo']);
  const [paymentAmounts, setPaymentAmounts] = useState<{ [key: string]: number | string }>({ Efectivo: '' });

  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null, sunat_qr_value: string | null } | null>(null);
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [printablePdfUrl, setPrintablePdfUrl] = useState<string | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);


  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;

  const totalPaid = Object.values(paymentAmounts).reduce((acc, amount) => acc + (Number(amount) || 0), 0);
  const difference = total - totalPaid;
  
  const tipoDocCod = type === 'factura' ? '01' : '03';
  const currentSeriePrefix = type === 'factura' ? 'F' : 'B';

  useEffect(() => {
    setDate(new Date());
  }, []);
  
  const fetchCorrelative = async () => {
    const activeBranchId = localStorage.getItem('activeBranchId') || 'principal';
    
    const { data, error } = await supabaseClient
        .from('series_correlativos')
        .select('serie, correlativo_actual')
        .eq('tipo_documento', tipoDocCod)
        .eq('serie_prefijo', currentSeriePrefix)
        .eq('sucursal_id', activeBranchId)
        .single();

    let currentSerie = 1;
    let nextCorrelative = 1;

    if (error && error.code !== 'PGRST116') { // PGRST116 is "No rows returned"
        console.error('Error fetching correlative:', error);
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo obtener el correlativo.' });
        return;
    }

    if (data) {
        currentSerie = data.serie;
        nextCorrelative = data.correlativo_actual + 1;
    }
    
    setSeriePrefix(currentSeriePrefix);
    setSerie(String(currentSerie).padStart(3, '0'));
    setCorrelative(nextCorrelative);
  };
  
  useEffect(() => {
    fetchCorrelative();
  }, [type]);

  useEffect(() => {
    setIsClient(true);
    setTotalInWords(numberToWords(total));
  }, [total]);

  useEffect(() => {
    if (selectedPayments.length === 1) {
        const newAmounts: { [key: string]: number | string } = {};
        newAmounts[selectedPayments[0]] = '';
        setPaymentAmounts(newAmounts);
    }
  }, [total, items]);

  const softReset = () => {
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
    setSelectedPayments(['Efectivo']);
    setPaymentAmounts({Efectivo: ''});
  };

  const handleFullReset = () => {
    softReset();
    fetchCorrelative();
    setLastSubmittedInvoice(null);
    setPollingStatus('idle');
    setPrintablePdfUrl(null);
    setConfirmationData(null);
  }

  const handlePaymentMethodSelect = (methodId: string) => {
    if (pollingStatus !== 'idle') handleFullReset();

    const newSelection = selectedPayments.includes(methodId)
        ? selectedPayments.filter(m => m !== methodId)
        : [...selectedPayments, methodId];

    if (newSelection.length === 0) {
      toast({ variant: 'destructive', title: 'Atención', description: 'Debe seleccionar al menos un método de pago.' });
      return;
    }
    
    setSelectedPayments(newSelection);

    setPaymentAmounts(prevAmounts => {
        const newAmounts: { [key: string]: number | string } = {};
        for(const method of newSelection) {
            newAmounts[method] = prevAmounts[method] || '';
        }

        if (newSelection.length === 1) {
            newAmounts[newSelection[0]] = total > 0 ? total.toFixed(2) : '';
        } else {
             Object.keys(newAmounts).forEach(key => newAmounts[key] = '');
        }
        
        return newAmounts;
    });
  };
  
  const handlePaymentAmountChange = (methodId: string, amount: string) => {
      const sanitizedAmount = amount.replace(/[^0-9.]/g, '');
      const parts = sanitizedAmount.split('.');
      if (parts.length > 2 || (parts[1] && parts[1].length > 2)) {
          return; 
      }
      setPaymentAmounts(prev => ({
          ...prev,
          [methodId]: sanitizedAmount,
      }));
  };

 useEffect(() => {
    if (!lastSubmittedInvoice || pollingStatus !== 'polling') {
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
          .select('sunat_success, pdf_url, sunat_qr_value')
          .eq('serie_correlativo', lastSubmittedInvoice.serie_correlativo)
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
             if (lastSubmittedInvoice) {
                setLastSubmittedInvoice(prev => ({...prev!, sunat_qr_value: data.sunat_qr_value}));
            }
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
  }, [lastSubmittedInvoice, pollingStatus]);
  
  const handleProductSelect = (product: typeof products[0]) => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    setItems(prevItems => [
      ...prevItems,
      {
        id: product.id,
        code: product.code,
        description: product.description,
        quantity: 1,
        unitPrice: parseFloat(String(product.price)), 
        total: parseFloat(String(product.price)), 
      }
    ]);
  };
  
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

  const handleSearchClient = () => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    const foundClient = clients.find(c => c.doc === clientDoc);
    if (foundClient) {
      setClientName(foundClient.name);
      setClientDocType(foundClient.type === 'RUC' ? '6' : '1');
      toast({ title: 'Cliente encontrado', description: `Se ha cargado la información de ${foundClient.name}` });
    } else {
      setClientName('');
      toast({ variant: 'destructive', title: 'Cliente no encontrado', description: 'El RUC/DNI ingresado no está registrado.' });
    }
  };
  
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
    
    const formaPagoSunat = 'Contado';

    const payments = selectedPayments.map(method => ({
      metodo_pago: method,
      monto: Number(paymentAmounts[method] || 0)
    }));

    const invoiceData = {
      ublVersion: "2.1",
      fecVencimiento: formattedDate,
      tipoOperacion: "0101",
      tipoDoc: tipoDocCod,
      serie: fullSerie,
      correlativo: currentCorrelative,
      fechaEmision: formattedDate,
      formaPago: {
        moneda: "PEN",
        tipo: formaPagoSunat,
      },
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
          ubigueo: "150101",
        },
      },
      company: {
        ruc: Number(companyData.ruc),
        razonSocial: companyData.razonSocial,
        nombreComercial: companyData.razonSocial,
        sucursal_id: activeBranchId,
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
      valorVenta: subTotal,
      subTotal: total,
      mtoImpVenta: total,
      details: items.map(item => {
        const itemIgv = item.total * 0.18;
        const precioUnitarioConIgv = item.unitPrice * 1.18
        return {
          codProducto: item.code,
          descripcion: item.description,
          cantidad: item.quantity,
          unidad: "NIU", 
          mtoValorUnitario: item.unitPrice,
          mtoValorVenta: item.total,
          mtoBaseIgv: item.total,
          porcentajeIgv: 18,
          igv: itemIgv,
          tipAfeIgv: 10,
          totalImpuestos: itemIgv,
          mtoPrecioUnitario: precioUnitarioConIgv,
        };
      }),
      legends: [
        {
          code: "1000",
          value: totalInWords,
        },
      ],
      payments: payments
    };
    
    try {
        const API_URL = 'http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';
        
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(invoiceData),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            console.error("Error body from n8n:", errorBody);
            throw new Error(`Error en la API de n8n: ${response.status} ${response.statusText} - ${errorBody}`);
        }
        
        const responseData = await response.json();
        
        const correlativeResult = await updateCorrelative(
            invoiceData.tipoDoc,
            invoiceData.serie.startsWith('F') ? 'F' : 'B',
            activeBranchId
        );

        if (!correlativeResult.success) {
            throw new Error("No se pudo actualizar el correlativo en el servidor.");
        }

        setLastSubmittedInvoice({ 
            serie_correlativo: documentNumber,
            xml_request_base64: responseData.xml_request_base64 || null,
            sunat_qr_value: null,
        });
        setPollingStatus('polling');
        setConfirmationData({
            documentNumber,
            documentType: type === 'factura' ? 'Factura' : 'Boleta',
        });
        setIsConfirmationModalOpen(true);

    } catch (error: any) {
       console.error("Error al emitir:", error);
       setPollingStatus('error');
       toast({
        variant: "destructive",
        title: "Error Crítico al Emitir",
        description: error.message || "No se pudo completar la operación. Revise la consola.",
      });
    } finally {
        setIsLoading(false);
    }
  };
  
  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    if(pollingStatus !== 'polling') {
        handleFullReset();
    }
  };
  
  const buttonText = type === 'factura' ? 'Emitir Factura' : 'Emitir Boleta';
  const fullSerie = `${seriePrefix}${serie}`;

  return (
    <>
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
                          onChange={(e) => {
                            if (pollingStatus !== 'idle') handleFullReset();
                            setClientName(e.target.value)
                          }}
                        />
                        <Button type="button" variant="outline" size="icon" onClick={() => setIsClientModalOpen(true)}>
                            <PlusCircle className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="client-doc">RUC/DNI</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="client-doc"
                        placeholder="Número de documento"
                        value={clientDoc}
                        onChange={(e) => {
                           if (pollingStatus !== 'idle') handleFullReset();
                           setClientDoc(e.target.value)
                        }}
                      />
                      <Button type="button" variant="outline" size="icon" onClick={handleSearchClient}>
                        <Search className="h-4 w-4" />
                      </Button>
                    </div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 space-y-4">
              <ProductSelect onProductSelect={handleProductSelect} />
              
              {items.length > 0 ? (
                <InvoiceItemsTable 
                  items={items} 
                  onItemChange={handleItemChange}
                  onItemDelete={handleItemDelete}
                />
              ) : (
                <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted rounded-lg p-8 text-center">
                  <Archive className="h-10 w-10 text-muted-foreground" />
                  <p className="mt-4 text-muted-foreground">Aún no se han agregado productos.</p>
                  <p className="text-sm text-muted-foreground">Utilice el buscador para añadir productos a este comprobante.</p>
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
                  <Input value={fullSerie || 'Cargando...'} readOnly />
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
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !date && "text-muted-foreground"
                      )}
                      onClick={() => { if (pollingStatus !== 'idle') handleFullReset(); }}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={setDate}
                      initialFocus
                    />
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
                <div className="space-y-2">
                  <Label>Método de Pago</Label>
                    <div className="grid grid-cols-2 gap-2">
                        {paymentMethods.map((method) => (
                           <button
                                key={method.id}
                                type="button"
                                onClick={() => handlePaymentMethodSelect(method.id)}
                                className={cn(
                                    "flex items-center justify-center p-3 rounded-md border-2 transition-all h-20",
                                    selectedPayments.includes(method.id) ? "border-primary bg-primary/10" : "border-border bg-transparent hover:bg-muted"
                                )}
                            >
                                {method.type === 'image' ? (
                                    <div className="relative w-full h-full">
                                      <Image 
                                        src={method.source as string} 
                                        alt={method.label} 
                                        fill={true}
                                        className={cn(
                                            "object-contain", 
                                            method.id === 'Yape' && 'p-0',
                                            method.id === 'Plin' && 'p-0',
                                            method.id === 'Efectivo' && 'px-2 py-0',
                                            method.id === 'Tarjeta' && 'p-2',
                                        )}
                                      />
                                    </div>
                                ) : (
                                    <span className="flex items-center gap-2">
                                        {React.createElement(method.source as React.ElementType, { className: "h-5 w-5" })}
                                        <span className="font-medium">{method.label}</span>
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                {selectedPayments.length > 0 && (
                  <div className="space-y-2 pt-4">
                    {selectedPayments.map((methodId) => (
                      <div key={methodId} className="flex items-center gap-2">
                          <Label htmlFor={`payment-${methodId}`} className="w-20 text-muted-foreground">{methodId}</Label>                          <Input 
                              id={`payment-${methodId}`}
                              type="text"
                              inputMode="decimal"
                              placeholder="0.00"
                              value={paymentAmounts[methodId] || ''}
                              onChange={(e) => handlePaymentAmountChange(methodId, e.target.value)}
                          />
                      </div>
                    ))}
                    <div className="flex justify-between items-center pt-2 text-sm">
                      <span className="text-muted-foreground">Diferencia:</span>
                      <span className={cn(
                        "font-semibold",
                        difference === 0 ? "text-green-600" : "text-red-600"
                      )}>
                        S/ {difference.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              
                <div className="space-y-1 text-sm pt-4">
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
                        SON: {totalInWords}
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
            <Button type="submit" className="w-full" size="lg" disabled={items.length === 0 || !clientDoc || isLoading || !correlative || pollingStatus !== 'idle' || difference !== 0}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</> : buttonText}
            </Button>
             {lastSubmittedInvoice && (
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
      
      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm onSave={() => setIsClientModalOpen(false)} onCancel={() => setIsClientModalOpen(false)}/>
        </DialogContent>
      </Dialog>
      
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
                <DialogFooter className="flex-col gap-2">
                    <Button 
                      onClick={() => printablePdfUrl && window.open(printablePdfUrl, '_blank')} 
                      disabled={pollingStatus !== 'success'}
                      className="w-full"
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      Imprimir A4
                    </Button>
                    <Button 
                      variant="secondary" 
                      onClick={() => setIsTicketModalOpen(true)}
                      disabled={pollingStatus !== 'success' || !lastSubmittedInvoice?.xml_request_base64}
                      className="w-full"
                    >
                      <Receipt className="mr-2 h-4 w-4" />
                      Imprimir Ticket
                    </Button>
                    <Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">Cerrar</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}

      {isTicketModalOpen && lastSubmittedInvoice && (
        <TicketDialog 
          isOpen={isTicketModalOpen}
          onClose={() => setIsTicketModalOpen(false)}
          xmlBase64={lastSubmittedInvoice.xml_request_base64}
          qrValue={lastSubmittedInvoice.sunat_qr_value}
        />
      )}
    </>
  );
}
