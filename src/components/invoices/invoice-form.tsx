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
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { branchData } from "@/lib/data";
import { Badge } from "../ui/badge";
import { supabaseClient } from "@/lib/supabaseClient";
import Image from 'next/image';
import { TicketDialog } from './ticket-dialog';
import { ProductSelectionModal } from './product-selection-modal';
import type { Product } from '@/app/(app)/products/page';
import { getCorrelative, findClientByDoc } from '@/app/(app)/invoices/actions';

interface InvoiceFormProps {
  type: 'factura' | 'boleta';
}

type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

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
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string} | null>(null);
  
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  
  const [isClient, setIsClient] = useState(false);
  
  const [serie, setSerie] = useState<string>('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [seriePrefix, setSeriePrefix] = useState('');
  
  const [clientDocType, setClientDocType] = useState(type === 'factura' ? '6' : '1');
  const [isLoading, setIsLoading] = useState(false);
  
  const [selectedPayments, setSelectedPayments] = useState<string[]>(['Efectivo']);
  const [paymentAmounts, setPaymentAmounts] = useState<{ [key: string]: string }>({});

  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [printablePdfUrl, setPrintablePdfUrl] = useState<string | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  
  const mtoOperGravadas = items
    .filter(item => item.igv_type.startsWith('Gravado'))
    .reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  
  const mtoOperExoneradas = items
    .filter(item => item.igv_type.startsWith('Exonerado'))
    .reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
    
  const mtoOperInafectas = items
    .filter(item => item.igv_type.startsWith('Inafecto'))
    .reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  
  const mtoIGV = mtoOperGravadas * 0.18;
  const total = mtoOperGravadas * 1.18 + mtoOperExoneradas + mtoOperInafectas;
  const totalInWords = numberToWords(total);


  const totalPaid = Object.values(paymentAmounts).reduce((acc, amount) => acc + (Number(amount) || 0), 0);
  const difference = total - totalPaid;
  
  const tipoDocCod = type === 'factura' ? '01' : '03';
  
  const isPaymentSufficient = total > 0 && difference <= 0.005;

  const fetchCorrelative = React.useCallback(async () => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    const user = storedUser ? JSON.parse(storedUser) : null;
    const activeBranchId = user?.tienda_id;
    let branchSeriePrefix = user?.empresas?.serie_prefijo || '';
    
    // Admins need a default store, let's use the first one available
     if (!activeBranchId && user?.role === 'Administrador') {
        const { data: branches, error } = await supabaseClient.from('empresas').select('id, serie_prefijo').limit(1);
        if (error || !branches || branches.length === 0) {
            toast({ variant: 'destructive', title: 'Error', description: 'No se encontró una tienda por defecto para el administrador.' });
            return;
        }
        branchSeriePrefix = branches[0].serie_prefijo;
        localStorage.setItem('activeBranchId', branches[0].id); // save it for other operations
    } else if (!activeBranchId) {
        toast({ variant: 'destructive', title: 'Error', description: 'El usuario no tiene una tienda asignada.' });
        return;
    } else {
      localStorage.setItem('activeBranchId', activeBranchId); // Make sure it's set
    }


    const baseDocPrefix = type === 'factura' ? 'F' : 'B';
    const finalSeriePrefix = `${baseDocPrefix}${branchSeriePrefix}`;

    try {
        const result = await getCorrelative(tipoDocCod, finalSeriePrefix, activeBranchId || localStorage.getItem('activeBranchId'));

        if (result.error) {
            throw new Error(result.error);
        }
        
        let currentSerieNum = 1;
        let nextCorr = 1;
        
        if (result.data) {
            currentSerieNum = result.data.serie;
            nextCorr = result.data.correlativo_actual + 1;
        } else {
             // Serie no existe, la crearemos al emitir. Preparamos los datos.
            // Para la primera vez, el correlativo será 1.
        }
        
        setSeriePrefix(finalSeriePrefix);
        setSerie(String(currentSerieNum).padStart(2, '0'));
        setCorrelative(nextCorr);
        
    } catch (error: any) {
        console.error('Error fetching correlative:', error.message);
        toast({ 
            variant: 'destructive', 
            title: 'Error de Conexión', 
            description: `No se pudo obtener el correlativo: ${error.message}` 
        });
    }
  }, [type, tipoDocCod, toast]);
  
  useEffect(() => {
    setIsClient(true);
    setDate(new Date());
    setClientDocType(type === 'factura' ? '6' : '1');
    fetchCorrelative();
  }, [type, fetchCorrelative]);

 useEffect(() => {
    if (selectedPayments.length === 1 && total > 0) {
      setPaymentAmounts({ [selectedPayments[0]]: '' });
    } else if (total === 0) {
      setPaymentAmounts({});
    }

  }, [total, selectedPayments]);

  useEffect(() => {
    const newAmounts: { [key: string]: string } = {};
    selectedPayments.forEach(method => {
      newAmounts[method] = paymentAmounts[method] || '';
    });
    setPaymentAmounts(newAmounts);
  }, [selectedPayments]);

  const softReset = () => {
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
    setSelectedPayments(['Efectivo']);
    setPaymentAmounts({});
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

    let newSelection;
    if (selectedPayments.includes(methodId)) {
        newSelection = selectedPayments.filter(m => m !== methodId);
    } else {
        newSelection = [...selectedPayments, methodId];
    }
    
    if (newSelection.length === 0) {
      toast({ variant: 'destructive', title: 'Atención', description: 'Debe seleccionar al menos un método de pago.' });
      return;
    }
    
    setSelectedPayments(newSelection);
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
          .select('sunat_success, pdf_url, xml_request_base64')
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
            setLastSubmittedInvoice(prev => ({ ...prev!, xml_request_base64: data.xml_request_base64 }));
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
  
  const handleProductSelect = (product: Product, selectionType: 'unit' | 'box') => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    
    let salePriceWithoutTax: number;
    let quantity: number;
    let description = product.description;

    if (selectionType === 'box' && product.box_price !== null && product.box_units !== null) {
      salePriceWithoutTax = product.box_price;
      quantity = product.box_units;
      description = `${product.description} (CAJA X ${product.box_units})`;
    } else {
      salePriceWithoutTax = product.price;
      quantity = 1;
    }

    const newItem: InvoiceItem = {
      id: `${product.id}_${Date.now()}`,
      code: product.code,
      description: description,
      quantity: quantity,
      unitPrice: salePriceWithoutTax, 
      igv_type: product.igv_type, 
    };

    const existingItemIndex = items.findIndex(item => item.code === newItem.code && item.unitPrice === newItem.unitPrice);

    if (existingItemIndex > -1) {
      setItems(prevItems => {
        const newItems = [...prevItems];
        const existingItem = newItems[existingItemIndex];
        existingItem.quantity += newItem.quantity;
        return newItems;
      });
    } else {
      setItems(prevItems => [...prevItems, newItem]);
    }
  
    setIsProductModalOpen(false);
  };
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(prevItems => prevItems.map(item => {
      if (item.id === id) {
        return { ...item, [field]: value };
      }
      return item;
    }));
  };

  const handleItemDelete = (id: string) => {
    setItems(prevItems => prevItems.filter(item => item.id !== id));
  };
  

  const handleSearchClient = async () => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    if (!clientDoc) {
      toast({ variant: 'destructive', title: 'Error', description: 'Por favor, ingrese un número de documento.' });
      return;
    }
    
    const { data, error } = await findClientByDoc(clientDoc);

    if (error || !data) {
      setClientName('');
      toast({ variant: 'destructive', title: 'Cliente no encontrado', description: error || 'El RUC/DNI ingresado no está registrado.' });
    } else {
      setClientName(data.name);
      setClientDocType(data.num_doc.length === 11 ? '6' : '1');
      toast({ title: 'Cliente encontrado', description: `Se ha cargado la información de ${data.name}` });
    }
  };
  
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!correlative || !serie || !seriePrefix) {
        toast({ variant: "destructive", title: "Error", description: "El correlativo no se ha cargado. Por favor, recargue la página." });
        return;
    }
    setIsLoading(true);
    
    const activeBranchId = localStorage.getItem('activeBranchId');
    if (!activeBranchId) {
        toast({ variant: "destructive", title: "Error de Sesión", description: "No se encontró la tienda activa. Por favor, inicie sesión de nuevo." });
        setIsLoading(false);
        return;
    }
    
    const { data: companyData, error: companyError } = await supabaseClient.from('empresas').select('*').eq('id', activeBranchId).single();
     if (companyError || !companyData) {
        toast({ variant: "destructive", title: "Error de Configuración", description: "No se pudieron cargar los datos de la empresa." });
        setIsLoading(false);
        return;
    }

    const fullSerie = `${seriePrefix}${serie}`;

    const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
    const currentCorrelative = String(correlative).padStart(8, '0');
    const documentNumber = `${fullSerie}-${currentCorrelative}`;
    
    const invoiceData = {
      ublVersion: "2.1",
      tipoOperacion: "0101",
      tipoDoc: tipoDocCod,
      serie: fullSerie,
      correlativo: currentCorrelative,
      fechaEmision: formattedDate,
      fecVencimiento: formattedDate,
      formaPago: {
        moneda: "PEN",
        tipo: "Contado",
      },
      tipoMoneda: "PEN",
      client: {
        tipoDoc: clientDocType,
        numDoc: clientDoc,
        rznSocial: clientName,
      },
      company: {
        ruc: companyData.ruc,
        razonSocial: companyData.razon_social,
        nombreComercial: companyData.name,
        sucursal_id: activeBranchId,
        address: {
          direccion: companyData.direccion,
          provincia: companyData.province,
          departamento: companyData.department,
          distrito: companyData.district,
          ubigueo: "150101", 
        },
      },
      mtoOperGravadas: mtoOperGravadas,
      mtoOperExoneradas: mtoOperExoneradas,
      mtoOperInafectas: mtoOperInafectas,
      mtoIGV: mtoIGV,
      valorVenta: mtoOperGravadas + mtoOperExoneradas + mtoOperInafectas,
      subTotal: total,
      mtoImpVenta: total,
      details: items.map(item => {
        const isGravado = item.igv_type.startsWith('Gravado');
        const mtoValorUnitario = item.unitPrice; // This is already without IGV
        const mtoValorVenta = mtoValorUnitario * item.quantity;
        const lineIgv = isGravado ? mtoValorVenta * 0.18 : 0;
        const mtoPrecioUnitario = isGravado ? mtoValorUnitario * 1.18 : mtoValorUnitario;
        
        let tipAfeIgv;
        if (item.igv_type.startsWith('Gravado')) tipAfeIgv = 10;
        else if (item.igv_type.startsWith('Exonerado')) tipAfeIgv = 20;
        else if (item.igv_type.startsWith('Inafecto')) tipAfeIgv = 30;
        else tipAfeIgv = 10;
        
        return {
            codProducto: item.code,
            unidad: "NIU",
            descripcion: item.description,
            cantidad: item.quantity,
            mtoValorUnitario: mtoValorUnitario,
            mtoValorVenta: mtoValorVenta,
            mtoBaseIgv: isGravado ? mtoValorVenta : 0,
            porcentajeIgv: isGravado ? 18 : 0,
            igv: lineIgv,
            tipAfeIgv: tipAfeIgv, 
            totalImpuestos: lineIgv,
            mtoPrecioUnitario: mtoPrecioUnitario,
        };
      }),
      legends: [{ code: "1000", value: totalInWords }],
      payments: selectedPayments.map(method => ({
        moneda: "PEN",
        monto: parseFloat(String(paymentAmounts[method] || totalPaid)) || 0,
        metodo_pago: method,
      })),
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
        throw new Error(`Error en la API de n8n: ${response.status} - ${errorBody}`);
      }

      const responseData = await response.json();
      
      await updateCorrelative(tipoDocCod, seriePrefix, activeBranchId);

      setLastSubmittedInvoice({ 
        serie_correlativo: documentNumber,
        xml_request_base64: responseData.xml_request_base64 || null, 
      });
      
      setPollingStatus('polling');
      
      setConfirmationData({
        documentType: type === 'factura' ? 'Factura' : 'Boleta',
        documentNumber: documentNumber,
      });

      setIsConfirmationModalOpen(true);

    } catch (error: any) {
       console.error("Error al emitir comprobante:", error);
       setPollingStatus('error');
       toast({
        variant: "destructive",
        title: "Error Crítico al Emitir",
        description: error.message || "No se pudo completar la operación.",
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

  return (
    <>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="client-name">Razón Social / Nombre</Label>
                  <Input id="client-name" placeholder="Nombre del cliente" value={clientName} onChange={(e) => setClientName(e.target.value)} disabled={isLoading || pollingStatus !== 'idle'}/>
                </div>
                <div className="flex-1 space-y-2">
                  <Label htmlFor="client-doc">{type === 'factura' ? 'RUC Cliente' : 'DNI Cliente'}</Label>
                  <div className="flex gap-2">
                    <Input id="client-doc" placeholder="Número de documento" value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} disabled={isLoading || pollingStatus !== 'idle'}/>
                    <Button type="button" variant="outline" size="icon" onClick={handleSearchClient} className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0" disabled={isLoading || pollingStatus !== 'idle'}>
                      <Search className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="outline" size="icon" onClick={() => setIsClientModalOpen(true)} disabled={isLoading || pollingStatus !== 'idle'}>
                      <PlusCircle className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
              <CardContent className="p-6 space-y-4">
                <Button type="button" variant="outline" className="w-full justify-center" onClick={() => setIsProductModalOpen(true)}>
                  <Search className="mr-2 h-4 w-4" />
                  Buscar y Añadir Producto
                </Button>
              </CardContent>
            </Card>

          <Card>
            <CardContent className="p-6">
              {items.length > 0 ? (
                <InvoiceItemsTable items={items} onItemChange={handleItemChange} onItemDelete={handleItemDelete} />
              ) : (
                <div className="flex flex-col items-center justify-center text-center h-48 border-2 border-dashed rounded-lg">
                  <Archive className="h-10 w-10 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">Los productos que añada aparecerán aquí.</p>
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
                  <Input value={serie ? `${seriePrefix}${serie}` : '...'} readOnly className="bg-muted/50"/>
                  <Input value={correlative ? String(correlative).padStart(8, '0') : '...'} readOnly className="bg-muted/50"/>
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
                      disabled={isLoading || pollingStatus !== 'idle'}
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
                <Label htmlFor="currency">Moneda</Label>
                <Select defaultValue="PEN" disabled={isLoading || pollingStatus !== 'idle'}>
                  <SelectTrigger id="currency">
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
               <div>
                <Label>Métodos de Pago</Label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {paymentMethods.map((method) => {
                    const isLarge = ['Yape', 'Plin', 'Efectivo'].includes(method.id);
                    const isSelected = selectedPayments.includes(method.id);
                    return (
                      <Button 
                        type="button"
                        key={method.id}
                        variant="outline"
                        onClick={() => handlePaymentMethodSelect(method.id)}
                        className={cn(
                          "h-auto p-3 flex flex-col gap-2 transition-all duration-200 border-2",
                          isSelected ? "border-primary ring-2 ring-primary/50" : "border-input"
                        )}
                        disabled={isLoading || pollingStatus !== 'idle'}
                      >
                        <div className={cn("relative h-10", isLarge ? "w-28" : "w-20")}>
                          <Image 
                            src={method.source} 
                            alt={method.label} 
                            layout="fill" 
                            objectFit="contain" 
                          />
                        </div>
                        <span className="text-xs">{method.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
              {selectedPayments.map((method) => (
                <div key={method} className="space-y-2">
                  <Label htmlFor={`payment-${method}`}>Monto {method}</Label>
                  <Input id={`payment-${method}`} placeholder="0.00" value={paymentAmounts[method] || ''} onChange={(e) => handlePaymentAmountChange(method, e.target.value)} disabled={isLoading || pollingStatus !== 'idle'}/>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-2">
              <div className="flex justify-between text-sm">
                <span>Ope. Gravada:</span>
                <span>S/ {mtoOperGravadas.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>IGV (18%):</span>
                <span>S/ {mtoIGV.toFixed(2)}</span>
              </div>
              <div className="border-t my-2"></div>
              <div className="flex justify-between font-bold text-base">
                <span>Importe Total:</span>
                <span>S/ {total.toFixed(2)}</span>
              </div>
               {isClient && total > 0 && (
                  <>
                    <div className="flex justify-between text-sm text-muted-foreground pt-2">
                        <span>Total Pagado:</span>
                        <span>S/ {totalPaid.toFixed(2)}</span>
                    </div>
                    <div
                      className={cn('flex justify-between text-sm font-semibold', {
                        'text-red-600': difference > 0.005,
                        'text-green-600': difference <= 0.005,
                      })}
                    >
                      <span>{difference > 0.005 ? 'Faltante:' : 'Vuelto:'}</span>
                      <span>S/ {Math.abs(difference).toFixed(2)}</span>
                    </div>
                  </>
              )}
              <p className="text-xs text-muted-foreground text-center pt-2">SON: {totalInWords}</p>
            </CardContent>
          </Card>
          <div className="space-y-2">
            <Button 
                type="submit" 
                className="w-full" 
                size="lg" 
                disabled={isLoading || pollingStatus !== 'idle' || items.length === 0 || !isPaymentSufficient}
            >
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Procesando...</> : `Emitir ${type === 'factura' ? 'Factura' : 'Boleta'}`}
            </Button>
          </div>
        </div>
      </form>

      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Crear Nuevo Cliente</DialogTitle>
          </DialogHeader>
          <ClientForm client={null} onSave={() => {}} onCancel={() => setIsClientModalOpen(false)} />
        </DialogContent>
      </Dialog>
      
      
      <ProductSelectionModal 
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        onProductSelect={handleProductSelect}
      />
      

      {confirmationData && (
        <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => {
           if (!isOpen) {
             handleCloseConfirmationModal();
           }
           setIsConfirmationModalOpen(isOpen);
        }}>
          <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
            <DialogHeader className="items-center text-center">
                <div className={cn("rounded-full p-3", 
                    pollingStatus === 'success' ? 'bg-green-100' : 
                    (pollingStatus === 'error' || pollingStatus === 'timeout') ? 'bg-red-100' : 'bg-blue-100'
                )}>
                  {pollingStatus === 'polling' && <Info className="h-8 w-8 text-blue-500" />}
                  {pollingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}
                  {(pollingStatus === 'error' || pollingStatus === 'timeout') && <AlertTriangle className="h-8 w-8 text-red-500" />}
                </div>
                <DialogTitle className="text-xl">{confirmationData.documentType} Emitida</DialogTitle>
            </DialogHeader>
             <div className="p-4 space-y-4 text-center">
                 <div className="text-muted-foreground">
                    {confirmationData.documentType} N° <Badge variant="secondary" className="text-base">{confirmationData.documentNumber}</Badge>
                 </div>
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
                        <span>Error en la consulta SUNAT.</span>
                        <p className='text-xs text-muted-foreground font-normal'>El comprobante puede ser válido. Revise en la sección de consultas.</p>
                    </div>
                )}
            </div>
            <DialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2">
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
                <Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">
                  {pollingStatus === 'polling' ? 'Cerrar y Emitir Otro' : 'Finalizar y Emitir Otro'}
                </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {isTicketModalOpen && lastSubmittedInvoice && (
        <TicketDialog 
          isOpen={isTicketModalOpen}
          onClose={() => setIsTicketModalOpen(false)}
          xmlBase64={lastSubmittedInvoice.xml_request_base64}
        />
      )}
    </>
  );
}
