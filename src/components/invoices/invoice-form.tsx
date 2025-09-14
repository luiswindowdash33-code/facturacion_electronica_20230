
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
import { clients, branchData } from "@/lib/data";
import { Badge } from "../ui/badge";
import { supabaseClient } from "@/lib/supabaseClient";
import Image from 'next/image';
import { TicketDialog } from './ticket-dialog';
import { ProductSelectionModal } from './product-selection-modal';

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
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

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

  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [printablePdfUrl, setPrintablePdfUrl] = useState<string | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [productToAdd, setProductToAdd] = useState<any>(null);


  const subTotal = items.reduce((acc, item) => acc + (item.total || 0), 0);
  const igv = subTotal * 0.18;
  const total = subTotal + igv;

  const totalPaid = Object.values(paymentAmounts).reduce((acc, amount) => acc + (Number(amount) || 0), 0);
  const difference = total - totalPaid;
  
  const tipoDocCod = type === 'factura' ? '01' : '03';
  const currentSeriePrefix = type === 'factura' ? 'F' : 'B';

  useEffect(() => {
    setDate(new Date());
    setClientDocType(type === 'factura' ? '6' : '1');
  }, [type]);
  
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

    // Si el total cambia, no reseteamos los montos, el usuario debe ajustarlos.
    if (total === 0) {
      const newAmounts: { [key: string]: number | string } = {};
      selectedPayments.forEach(method => {
        newAmounts[method] = '';
      });
      setPaymentAmounts(newAmounts);
    }
  }, [total, selectedPayments]);

  const softReset = () => {
    setClientName('');
    setClientDoc('');
    setItems([]);
    setDate(new Date());
    setSelectedPayments(['Efectivo']);
    setPaymentAmounts({Efectivo: ''});
    setProductToAdd(null);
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

    const newAmounts: { [key: string]: number | string } = {};
    newSelection.forEach(method => {
      newAmounts[method] = paymentAmounts[method] || ''; // Mantener monto si ya existía
    });

    setPaymentAmounts(newAmounts);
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
  
  const handleProductSelect = (product: any, selectionType: 'unit' | 'box') => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    
    // El precio de la BD (price) es el precio de venta CON IGV.
    // Para los cálculos, necesitamos el valor unitario SIN IGV.
    const priceWithIgv = selectionType === 'box' ? product.box_price : product.price;
    const valueWithoutIgv = priceWithIgv / 1.18;

    setProductToAdd({
        ...product,
        quantity: 1,
        unitPrice: valueWithoutIgv, // Guardamos el valor SIN IGV
        isBox: selectionType === 'box',
        baseQuantity: selectionType === 'box' ? product.box_units : 1,
        displayPrice: priceWithIgv // Precio CON IGV para mostrar
    });

    setIsProductModalOpen(false);
  };
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(prevItems => prevItems.map(item => {
      if (item.id === id) {
        const newItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
           const quantity = parseFloat(String(newItem.quantity) || '0');
           const unitPrice = parseFloat(String(newItem.unitPrice) || '0'); // Este es valor sin IGV
           newItem.total = quantity * unitPrice; // El total es SIN IGV
        }
        return newItem;
      }
      return item;
    }));
  };

  const handleItemDelete = (id: string) => {
    setItems(prevItems => prevItems.filter(item => item.id !== id));
  };
  
  const handleAddProductToSale = () => {
    if (!productToAdd) return;

    const quantityMultiplier = Number(productToAdd.quantity) || 1;
    
    let quantityToAdd;
    let pricePerUnitWithoutIgv; // Este es el mtoValorUnitario
    let description;

    if (productToAdd.isBox) {
        quantityToAdd = productToAdd.baseQuantity * quantityMultiplier;
        // El unitPrice del producto a añadir ya es el valor sin IGV
        pricePerUnitWithoutIgv = productToAdd.unitPrice / productToAdd.baseQuantity; 
        description = `${productToAdd.description} (CAJA X ${productToAdd.baseQuantity})`;
    } else {
        quantityToAdd = quantityMultiplier;
        pricePerUnitWithoutIgv = productToAdd.unitPrice; // Ya es sin IGV
        description = productToAdd.description;
    }
    
    const newItem: InvoiceItem = {
        id: productToAdd.id + (productToAdd.isBox ? '_box' : '_unit'),
        code: productToAdd.code,
        description: description,
        quantity: quantityToAdd,
        unitPrice: pricePerUnitWithoutIgv, // Valor unitario SIN IGV
        total: quantityToAdd * pricePerUnitWithoutIgv, // Total de línea SIN IGV
    };
    
    const existingItemIndex = items.findIndex(item => item.id === newItem.id);

    if (existingItemIndex > -1) {
        setItems(prevItems => {
            const newItems = [...prevItems];
            const existingItem = newItems[existingItemIndex];
            existingItem.quantity += newItem.quantity;
            existingItem.total = existingItem.quantity * existingItem.unitPrice; // recalcular total sin igv
            return newItems;
        });
    } else {
        setItems(prevItems => [...prevItems, newItem]);
    }

    setProductToAdd(null);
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
    
    const invoiceData = {
      ublVersion: "2.1",
      tipoDoc: tipoDocCod,
      serie: fullSerie,
      correlativo: currentCorrelative,
      fechaEmision: formattedDate,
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
        const mtoPrecioUnitario = item.unitPrice * 1.18;
        return {
            codProducto: item.code,
            unidad: "NIU",
            descripcion: item.description,
            cantidad: item.quantity,
            mtoValorUnitario: item.unitPrice, // Valor unitario SIN IGV
            mtoValorVenta: item.total, // Total de línea SIN IGV
            mtoBaseIgv: item.total, // Base imponible para IGV
            porcentajeIgv: 18,
            igv: item.total * 0.18,
            tipAfeIgv: 10,
            totalImpuestos: item.total * 0.18,
            mtoPrecioUnitario: mtoPrecioUnitario, // Precio de venta unitario CON IGV
        };
      }),
      legends: [{ code: "1000", value: totalInWords }],
      payments: selectedPayments.map(method => ({
        moneda: "PEN",
        monto: parseFloat(String(paymentAmounts[method])) || 0,
        tipo: method,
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
      
      await updateCorrelative(tipoDocCod, currentSeriePrefix, activeBranchId);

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

  const renderProductSelector = () => {
    if (type === 'factura') {
      return (
        <Card>
          <CardContent className="p-6 space-y-4">
            <Button type="button" variant="outline" className="w-full justify-center" onClick={() => setIsProductModalOpen(true)}>
              <Search className="mr-2 h-4 w-4" />
              Buscar y Añadir Producto
            </Button>
            {productToAdd && (
              <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
                 <div>
                    <Label className="text-muted-foreground text-xs">Producto Seleccionado</Label>
                    <p className="font-semibold">{productToAdd.description} {productToAdd.isBox && `(CAJA X ${productToAdd.baseQuantity})`}</p>
                 </div>
                 <div className="grid grid-cols-3 gap-4 items-end">
                    <div className="space-y-2 col-span-1">
                        <Label htmlFor="product-quantity">Cantidad ({productToAdd.isBox ? 'Cajas' : 'Unid.'})</Label>
                        <Input
                            id="product-quantity"
                            type="number"
                            value={productToAdd.quantity}
                            onChange={(e) => setProductToAdd({ ...productToAdd, quantity: parseInt(e.target.value) || 1 })}
                            min="1"
                        />
                    </div>
                    <div className="space-y-2 col-span-1">
                        <Label>Precio ({productToAdd.isBox ? 'por Caja' : 'por Unid.'})</Label>
                        <Input
                            value={`S/ ${productToAdd.displayPrice.toFixed(2)}`}
                            readOnly
                            className="bg-muted/50"
                        />
                    </div>
                    <Button type="button" onClick={handleAddProductToSale} className="col-span-1">
                      <PlusCircle className="mr-2 h-4 w-4"/>
                      Añadir
                    </Button>
                 </div>
              </div>
            )}
          </CardContent>
        </Card>
      );
    }
    // Render original product selector for 'boleta'
    return (
      <Card>
        <CardContent className="p-6">
        </CardContent>
      </Card>
    );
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
          
          {renderProductSelector()}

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
                    return (
                      <Button 
                        type="button"
                        key={method.id}
                        variant={selectedPayments.includes(method.id) ? "secondary" : "outline"}
                        onClick={() => handlePaymentMethodSelect(method.id)}
                        className="h-auto p-3 flex flex-col gap-2"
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
                <span>S/ {subTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>IGV (18%):</span>
                <span>S/ {igv.toFixed(2)}</span>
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
                     <div className={cn("flex justify-between text-sm font-semibold", difference > 0 ? 'text-amber-600' : 'text-green-600')}>
                        <span>{difference > 0 ? 'Faltante:' : 'Vuelto:'}</span>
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
                disabled={isLoading || pollingStatus !== 'idle' || difference > 0 || total === 0 || items.length === 0}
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
      
      {type === 'factura' && (
          <ProductSelectionModal 
            isOpen={isProductModalOpen}
            onClose={() => setIsProductModalOpen(false)}
            onProductSelect={handleProductSelect}
          />
      )}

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
                 <p className="text-muted-foreground">
                    {confirmationData.documentType} N° <Badge variant="secondary" className="text-base">{confirmationData.documentNumber}</Badge>
                 </p>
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
