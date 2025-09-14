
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
import { ProductSelectNew } from "@/components/invoices/product-select-new";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { clients, branchData } from "@/lib/data";
import { Badge } from "../ui/badge";
import { supabaseClient } from "@/lib/supabaseClient";
import Image from 'next/image';
import { TicketDialog } from './ticket-dialog';

const products = [
    { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', category: 'Lacteos', price: 90.00, box_units: 10, box_price: 85.00 },
    { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', category: 'Bebidas', price: 60.00, box_units: null, box_price: null },
    { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', category: 'Limpieza', price: 60.00, box_units: 20, box_price: 110.00 },
    { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', category: 'Abarrotes', price: 90.00, box_units: null, box_price: null },
    { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', category: 'Carnes', price: 80.00, box_units: 5, box_price: 390.00 },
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

  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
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
  
  const handleProductAdd = (product: any, quantity: number, unitPrice: number) => {
    if (pollingStatus !== 'idle') {
      handleFullReset();
    }
    setItems(prevItems => [
      ...prevItems,
      {
        id: product.id,
        code: product.code,
        description: product.description,
        quantity: quantity,
        unitPrice: unitPrice, 
        total: quantity * unitPrice, 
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
    const currentCorrelative = String(correlativode>¡Claro que sí! Es la mejor forma de asegurar que estamos en la misma página.

He modificado el formulario de facturas para mostrarte cómo se vería la nueva sección para añadir productos.

**Qué he hecho:**
1.  **Creé un componente visual temporal** llamado `product-select-new.tsx`. Este componente contiene la nueva lógica que discutimos: el buscador, los campos de cantidad y precio, el checkbox para la caja y el botón de "Añadir".
2.  **Lo puse en el formulario de facturas.** Reemplacé el buscador antiguo por este nuevo componente para que puedas verlo en acción.

**¿Qué verás ahora?**

Ve a "Comprobantes" -> "Crear Factura". En lugar del simple botón de búsqueda, verás una sección más completa:
1.  Un **buscador de productos**.
2.  Debajo, los campos para **Cantidad** y **Precio**.
3.  Si seleccionas un producto que tiene precio por caja (como el "Dolo Aneurin" de nuestro ejemplo), aparecerá un **checkbox para "Vender como Caja"**.
4.  Un botón de **"Añadir a la Venta"**.

Juega con él: busca un producto, marca y desmarca el checkbox, y verás cómo los campos de cantidad y precio cambian solos. Esto es solo un "dibujo" interactivo. El botón "Añadir" aún no hace nada, es solo para que te hagas una idea del flujo.

Dime qué te parece esta nueva forma de trabajar. ¿Es más clara? ¿Es intuitiva para un vendedor?