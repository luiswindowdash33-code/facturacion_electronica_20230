'use client';

import * as React from 'react';
import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Archive, Search, CalendarIcon, CheckCircle, Loader2, AlertTriangle, FileText, Receipt, Store, MessageSquareWarning, ShieldCheck, AlertCircle as AlertCircleIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn, numberToWords } from "@/lib/utils";
import { format, formatInTimeZone } from 'date-fns-tz';
import { es } from "date-fns/locale";
import { ClientForm } from "@/components/clients/client-form";
import { InvoiceItemsTable, type InvoiceItem } from "@/components/invoices/invoice-items-table";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "../ui/badge";
import { supabaseClient } from "@/lib/supabaseClient";
import Image from 'next/image';
import { TicketDialog } from './ticket-dialog';
import { InvoiceDialog } from './invoice-dialog';
import type { Product, ProductPackage } from '@/app/app/products/page';
import type { Branch } from '@/app/app/empresas/sucursales/page';
import { getCorrelative, emitInvoiceDirectly, getSunatConfig } from '@/app/app/invoices/actions';
import { createClient as createClientAction, getNextClientCode, updateClient, queryRucDni, findClientByDoc } from '@/app/app/clients/actions';
import { ProductSelectionModal } from './product-selection-modal';
import { Checkbox } from '../ui/checkbox';
import type { Client } from '@/app/app/clients/page';
import detraccionesData from '@/lib/detracciones.json';

interface InvoiceFormProps {
  type: 'factura' | 'boleta';
}

type ProcessingStatus = 'idle' | 'processing' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

const paymentMethods = [
  { id: 'Efectivo', label: 'Efectivo', logo: 'https://cdn.aglty.io/scotiabank-peru/imagenes/2023/marcas/logo-pagoefectivo-compress.png' },
  { id: 'Tarjeta', label: 'Tarjeta', logo: 'https://logos-world.net/wp-content/uploads/2020/05/Visa-Logo-700x394.png' },
  { id: 'Yape', label: 'Yape', logo: 'https://upload.wikimedia.org/wikipedia/commons/0/08/Icono_de_la_aplicaci%C3%B3n_Yape.png' },
  { id: 'Plin', label: 'Plin', logo: 'https://logos-world.net/wp-content/uploads/2024/11/Plin-Interbank-Logo-500x281.png' },
];

export function InvoiceForm({ type }: InvoiceFormProps) {
  const { toast } = useToast();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string, errorDetails?: any} | null>(null);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [currentClient, setCurrentClient] = useState<Partial<Client> & { ubigeo?: string | null }>({ num_doc: '', name: '', address: '', ubigeo: '', });
  const [clientForModal, setClientForModal] = useState<Partial<Client> | null>(null);
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [serie, setSerie] = useState<string>('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [seriePrefix, setSeriePrefix] = useState('');
  const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(true);
  const [clientDocType, setClientDocType] = useState(type === 'factura' ? '6' : '1');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedPayments, setSelectedPayments] = useState<string[]>(['Efectivo']);
  const [paymentAmounts, setPaymentAmounts] = useState<{ [key: string]: string }>({});
  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null, lastErrorId: number | null } | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>('idle');
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false); 
  const [userData, setUserData] = useState<any>(null);
  const [allBranches, setAllBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [isGenericClient, setIsGenericClient] = useState(false);
  const [logoForPrint, setLogoForPrint] = useState<string | null>(null);
  const [sunatConfig, setSunatConfig] = useState<any>(null);
  
  const mtoOperGravadas = items.filter(item => item.igv_type.startsWith('Gravado')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoOperExoneradas = items.filter(item => item.igv_type.startsWith('Exonerado')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoOperInafectas = items.filter(item => item.igv_type.startsWith('Inafecto')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoIGV = mtoOperGravadas * 0.18;
  const total = Math.round((mtoOperGravadas * 1.18 + mtoOperExoneradas + mtoOperInafectas) * 100) / 100;
  const tipoDocCod = type === 'factura' ? '01' : '03';

  const detractionInfo = useMemo(() => {
    if (type !== 'factura' || !sunatConfig?.detraccion_codigo || !sunatConfig?.bancos_json?.BN) return null;
    const activity = detraccionesData.find(d => d.code === sunatConfig.detraccion_codigo);
    if (!activity || total <= activity.minAmount) return null;
    
    const amount = Math.round(total * (activity.percentage / 100));
    return { ...activity, amount };
  }, [total, type, sunatConfig]);
  
  const totalPaid = useMemo(() => {
    return selectedPayments.reduce((acc, method) => acc + (parseFloat(paymentAmounts[method] || '0') || 0), 0);
  }, [paymentAmounts, selectedPayments]);

  const paymentStatus = useMemo(() => {
    if (items.length === 0) return null;
    const diff = totalPaid - total;
    if (Math.abs(diff) < 0.01 && total > 0) return { isComplete: true, text: `S/ 0.00`, label: 'PAGADO', color: 'text-green-600' };
    else if (diff > 0.01) return { isComplete: true, text: `S/ ${diff.toFixed(2)}`, label: 'VUELTO', color: 'text-green-600' };
    else return { isComplete: false, text: `S/ ${(-diff).toFixed(2)}`, label: 'FALTANTE', color: 'text-red-600' };
  }, [total, totalPaid, items]);

  const areClientDetailsComplete = useMemo(() => {
    if (isGenericClient) return true;
    const hasBaseInfo = !!currentClient.num_doc && !!currentClient.name;
    const requiresAddressAndUbigeo = type === 'factura' || (type === 'boleta' && total > 700);
    if (requiresAddressAndUbigeo) return hasBaseInfo && !!currentClient.address && !!currentClient.ubigeo;
    return hasBaseInfo;
  }, [currentClient, isGenericClient, type, total]);

  const fetchCorrelative = useCallback(async (user: any, branchId: string) => {
    setIsLoadingCorrelative(true); setCorrelative(null); setSerie(''); setSeriePrefix('');
    const branch = allBranches.find(b => b.id.toString() === branchId);
    if (!branch) { setIsLoadingCorrelative(false); return; }
    const baseDocPrefix = type === 'factura' ? 'F' : 'B';
    const finalSeriePrefix = `${baseDocPrefix}${branch.serie_prefijo}`;
    try {
        const result = await getCorrelative(tipoDocCod, finalSeriePrefix, branchId);
        if (result.error) throw new Error(result.error);
        let curS = 1; let nCorr = 1;
        if (result.data) { curS = result.data.serie; nCorr = result.data.correlativo_actual + 1; }
        setSeriePrefix(finalSeriePrefix); setSerie(String(curS).padStart(2, '0')); setCorrelative(nCorr);
    } catch (e: any) { toast({ variant: 'destructive', title: 'Error Correlativo', description: e.message }); }
    finally { setIsLoadingCorrelative(false); }
  }, [type, tipoDocCod, toast, allBranches]);
  
  useEffect(() => {
    const loadInitialData = async () => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            try {
                const user = JSON.parse(storedUser); setUserData(user);
                const [branchesData, sunatConfData] = await Promise.all([
                    supabaseClient.from('empresas').select('*'),
                    getSunatConfig()
                ]);

                if (branchesData.error) throw new Error('No se pudieron cargar las tiendas.');
                setAllBranches(branchesData.data || []);
                if (sunatConfData.data) setSunatConfig(sunatConfData.data);

            } catch (e: any) { toast({ variant: 'destructive', title: 'Error de Sesión', description: e.message }); }
        }
    };
    loadInitialData();
  }, [toast]);

  useEffect(() => {
     const branchId = userData?.role === 'Colaborador' ? userData.tienda_id?.toString() : selectedBranchId;
     if (branchId && allBranches.length > 0) fetchCorrelative(userData, branchId);
  }, [userData, selectedBranchId, fetchCorrelative, allBranches]);
  
   useEffect(() => {
    if (isGenericClient) {
      setCurrentClient({ num_doc: '-', name: 'CLIENTES VARIOS', address: '', ubigeo: '', });
      setClientDocType('0');
    } else {
      setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
      setClientDocType(type === 'factura' ? '6' : '1');
    }
  }, [isGenericClient, type]);

  const handleFullReset = useCallback(() => {
    setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
    setItems([]); setDate(new Date()); setSelectedPayments(['Efectivo']); setPaymentAmounts({});
    setLastSubmittedInvoice(null); setProcessingStatus('idle'); setConfirmationData(null); setIsGenericClient(false); setLogoForPrint(null);
    const branchId = userData?.role === 'Colaborador' ? userData.tienda_id?.toString() : selectedBranchId;
    if (branchId) fetchCorrelative(userData, branchId);
  }, [userData, selectedBranchId, fetchCorrelative]);
  
  const handleProductSelect = (product: Product, selection: 'unit' | ProductPackage | 'box') => {
    if (processingStatus !== 'idle') handleFullReset();
    let salePriceWithoutTax: number; let description: string; let isPackage = false;
    const baseUnitIgvType: string = product.igv_type; let unitCode = product.unit_cod || 'NIU';
    let finalPrice: number;
    if (selection === 'unit') { finalPrice = product.price; description = product.description; }
    else if (selection === 'box') {
        const productWithBox = product as (Product & {box_price: number | null, box_units: number | null});
        finalPrice = productWithBox.box_price || 0;
        description = `${product.description} (P2 x${productWithBox.box_units || 1})`;
        isPackage = true;
    } else {
        finalPrice = selection.price; description = `${product.description} (P: ${selection.name})`; isPackage = true;
    }
    salePriceWithoutTax = baseUnitIgvType.startsWith('Gravado') ? finalPrice / 1.18 : finalPrice;
    const newItem: InvoiceItem = { id: `${product.id}_${selection === 'unit' ? 'unit' : (selection === 'box' ? 'box' : selection.id)}_${Date.now()}`, code: product.code, description: description, quantity: 1, unitPrice: salePriceWithoutTax, igv_type: baseUnitIgvType, isPackage: isPackage, unitCode: unitCode };
    const existingIndex = isPackage ? -1 : items.findIndex(item => item.code === newItem.code && !item.isPackage);
    if (existingIndex > -1) setItems(prev => prev.map((item, idx) => idx === existingIndex ? { ...item, quantity: item.quantity + 1 } : item));
    else setItems(prev => [...prev, newItem]);
    toast({ title: "Añadido", description: `"${newItem.description}"` });
  };
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => setItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  const handleItemDelete = (id: string) => setItems(prev => prev.filter(item => item.id !== id));
  
  const handleOpenClientModal = async () => {
    if (processingStatus !== 'idle') handleFullReset();
    const { num_doc } = currentClient;
    if (!num_doc || isGenericClient) {
      const nextCode = await getNextClientCode(); setClientForModal({ code: nextCode.data || '' }); setIsClientModalOpen(true); return;
    }
    setIsSearchingClient(true);
    try {
      const tiendaId = userData?.role === 'Administrador' ? (selectedBranchId ? Number(selectedBranchId) : undefined) : userData?.tienda_id;
      const localResult = await findClientByDoc(num_doc, tiendaId);
      if (localResult.data) setClientForModal(localResult.data);
      else {
        const apiResult = await queryRucDni(num_doc);
        if (apiResult.data) {
          const nextCode = await getNextClientCode(); setClientForModal({ ...apiResult.data, code: nextCode.data || '' });
        } else {
          const nextCode = await getNextClientCode(); setClientForModal({ num_doc, code: nextCode.data || '' });
        }
      }
    } catch (e: any) { const nextCode = await getNextClientCode(); setClientForModal({ num_doc, code: nextCode.data || '' }); }
    finally { setIsSearchingClient(false); setIsClientModalOpen(true); }
  };
  
  const handleSaveClient = async (clientData: Partial<Client>) => {
    const tiendaId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
    const finalData = { ...clientData, tienda_id: tiendaId ? Number(tiendaId) : null };
    const existing = await findClientByDoc(clientData.num_doc!, tiendaId ? Number(tiendaId) : undefined);
    const result = existing.data?.id ? await updateClient(existing.data.id, finalData) : await createClientAction(finalData);
    if (result.error) toast({variant: 'destructive', title: 'Error', description: result.error});
    else { toast({title: 'Éxito', description: `Cliente guardado.`}); setIsClientModalOpen(false); const nC = await findClientByDoc(clientData.num_doc!, tiendaId ? Number(tiendaId) : undefined); if (nC.data) setCurrentClient(nC.data); setClientForModal(null); }
  }
  
  const handlePaymentMethodToggle = (methodId: string) => {
    setSelectedPayments(prev => { if (prev.includes(methodId)) { if (prev.length === 1) return prev; return prev.filter(m => m !== methodId); } return [...prev, methodId]; });
  };

  const handlePaymentAmountChange = (methodId: string, value: string) => setPaymentAmounts(prev => ({ ...prev, [methodId]: value }));

  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    if(processingStatus !== 'processing') handleFullReset();
  };

  const handleRetrySubmit = async () => {
    setIsConfirmationModalOpen(false);
    setProcessingStatus('idle');
    setLastSubmittedInvoice(null);
    setConfirmationData(null);
    await handleSubmit(new Event('submit') as any);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const branchIdStr = userData?.role === 'Administrador' ? selectedBranchId : String(userData?.tienda_id || '');
    if (!correlative || !serie || !seriePrefix || !branchIdStr || !areClientDetailsComplete) { toast({ variant: "destructive", title: "Error", description: "Faltan datos." }); return; }
    
    setIsLoading(true); setProcessingStatus('processing');
    const fullSerie = `${seriePrefix}${serie}`;
    const documentNumber = `${fullSerie}-${String(correlative).padStart(8, '0')}`;
    setConfirmationData({ documentType: type === 'factura' ? 'Factura' : 'Boleta', documentNumber: documentNumber });
    setIsConfirmationModalOpen(true);
    
    const companyData = allBranches.find(b => b.id.toString() === branchIdStr);
    const rawPayments = selectedPayments.map(m => ({ monto: parseFloat(paymentAmounts[m] || '0'), metodo_pago: m })).filter(p => p.monto > 0);
    let totalAcumulado = 0;
    const finalPayments = [];
    for (const p of rawPayments) {
        const saldoPendiente = total - totalAcumulado;
        if (saldoPendiente <= 0) break;
        const montoAplicar = Math.round(Math.min(p.monto, saldoPendiente) * 100) / 100;
        finalPayments.push({ ...p, monto: montoAplicar });
        totalAcumulado += montoAplicar;
    }
    if (totalAcumulado < total && finalPayments.length > 0) {
        finalPayments[finalPayments.length - 1].monto = Math.round((finalPayments[finalPayments.length - 1].monto + (total - totalAcumulado)) * 100) / 100;
    }
    
    const formattedDate = date ? formatInTimeZone(date, 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX") : formatInTimeZone(new Date(), 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX");
    const totalWords = numberToWords(total);

    const rawData: any = {
      tipoOperacion: detractionInfo ? "1001" : "0101",
      tipoDoc: tipoDocCod, serie: fullSerie, correlativo: String(correlative).padStart(8, '0'), fechaEmision: formattedDate,
      legends: [{ code: "1000", value: totalWords }],
      client: { tipoDoc: clientDocType, numDoc: currentClient.num_doc, rznSocial: currentClient.name, address: { direccion: currentClient.address || '-', ubigeo: currentClient.ubigeo } },
      company: { ruc: sunatConfig.ruc, razonSocial: sunatConfig.razon_social, nombreComercial: companyData?.name, address: { direccion: companyData?.direccion, ubigeo: companyData?.razon_social } },
      details: items.map(item => ({ codProducto: item.code, unidad: item.unitCode, descripcion: item.description, cantidad: item.quantity, mtoValorUnitario: item.unitPrice, tipAfeIgv: item.igv_type.startsWith('Gravado') ? "10" : (item.igv_type.startsWith('Exonerado') ? "20" : "30") })),
      payments: finalPayments, config: { certificado: sunatConfig.certificate_pem, usuario_sol: sunatConfig.sol_user, clave_sol: sunatConfig.sol_pass, entorno: sunatConfig.environment }
    };

    if (detractionInfo) {
        rawData.detraccion = {
            codBienDetraccion: detractionInfo.code,
            ctaBanco: sunatConfig.bancos_json.BN,
            percent: detractionInfo.percentage,
            mount: detractionInfo.amount
        };
    }

    try {
        const result = await emitInvoiceDirectly(rawData, Number(branchIdStr));
        if (result.error) { setProcessingStatus('error'); setConfirmationData(prev => ({ ...prev!, errorDetails: { mensaje_sunat: result.error } })); }
        else if (result.data?.sunat_success) { 
          setProcessingStatus('success'); 
          setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: null, lastErrorId: null }); 
          if (sunatConfig.logo_base64) setLogoForPrint(sunatConfig.logo_base64); 
          fetchCorrelative(userData, branchIdStr); 
        }
        else { setProcessingStatus('error'); setConfirmationData(prev => ({ ...prev!, errorDetails: result.data?.error_details || result.data })); }
    } catch (e: any) { setProcessingStatus('error'); toast({ variant: "destructive", title: "Error", description: e.message }); }
    finally { setIsLoading(false); }
  };

  const handleOpenPrint = async (printType: 'a4' | 'ticket') => {
    if (!lastSubmittedInvoice?.serie_correlativo) return;
    
    setIsLoading(true);
    try {
        const { data: dbInvoice, error } = await supabaseClient
            .from('FACTURACION_SUNAT')
            .select('xml_request_base64')
            .eq('serie_correlativo', lastSubmittedInvoice.serie_correlativo)
            .single();
        
        if (error || !dbInvoice?.xml_request_base64) {
             throw new Error('El XML no se encuentra en la base de datos.');
        }
        
        setLastSubmittedInvoice(prev => ({ 
            ...prev!, 
            xml_request_base64: dbInvoice.xml_request_base64 
        }));

        if (printType === 'a4') setIsInvoiceModalOpen(true);
        else setIsTicketModalOpen(true);
    } catch (e: any) {
        toast({ 
            variant: 'destructive', 
            title: 'Procesando...', 
            description: 'Recuperando documento desde Supabase. Intente de nuevo en un segundo.' 
        });
    } finally {
        setIsLoading(false);
    }
  };

  const isEmissionButtonDisabled = isLoading || processingStatus !== 'idle' || items.length === 0 || !paymentStatus?.isComplete || !areClientDetailsComplete;

  return (
    <>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
        <div className="md:col-span-2 space-y-6">
           <Card><CardHeader><CardTitle>Datos de Emisión</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div className="space-y-2"><Label>Fecha</Label><Popover><PopoverTrigger asChild><Button type="button" variant="outline" className="w-full text-left" disabled={isLoading || processingStatus !== 'idle'}><CalendarIcon className="mr-2 h-4 w-4" />{date ? format(date, "dd/MM/yyyy", { locale: es }) : "Fecha"}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={date} onSelect={setDate} initialFocus /></PopoverContent></Popover></div>
              <div className="space-y-2"><Label>Número</Label><div className="flex gap-2"><Input value={isLoadingCorrelative ? '...' : (serie ? `${seriePrefix}${serie}` : '—')} readOnly className="bg-muted/50"/><Input value={isLoadingCorrelative ? '...' : (correlative ? String(correlative).padStart(8, '0') : '—')} readOnly className="bg-muted/50"/></div></div>
            </CardContent></Card>
          <Card><CardHeader><div className="flex justify-between items-center"><CardTitle>Cliente</CardTitle>{type === 'boleta' && (<div className="flex items-center space-x-2"><Checkbox id="generic-client" checked={isGenericClient} onCheckedChange={(c) => setIsGenericClient(c as boolean)} /><Label htmlFor="generic-client">Varios</Label></div>)}</div></CardHeader>
             <CardContent className="space-y-4">
                 <div className="flex flex-col sm:flex-row items-end gap-2">
                    <div className="space-y-2 flex-grow"><Label>{isGenericClient ? 'Doc' : (type === 'factura' ? 'RUC' : 'DNI/RUC')}</Label><Input value={currentClient.num_doc || ''} onChange={(e) => setCurrentClient(p => ({...p, num_doc: e.target.value}))} readOnly={isGenericClient} /></div>
                    <div className="space-y-2 flex-grow-[2]"><Label>Nombre</Label><Input value={currentClient.name || ''} readOnly className="bg-muted/50" /></div>
                    <Button type="button" onClick={handleOpenClientModal} disabled={isLoading || isSearchingClient || isGenericClient} className="h-10">{isSearchingClient ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}</Button>
                </div>
                {!isGenericClient && !!currentClient.num_doc && (<div className={cn("p-3 rounded-md border text-sm", areClientDetailsComplete ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800')}><div className="flex items-center gap-2 font-bold">{areClientDetailsComplete ? <CheckCircle className="h-4 w-4 text-green-600" /> : <AlertCircleIcon className="h-4 w-4 text-red-600" />}<span>{areClientDetailsComplete ? "Información Completa" : "Incompleto"}</span></div></div>)}
                
                {detractionInfo && (
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                      <AlertCircleIcon className="h-5 w-5 text-amber-600 mt-0.5" />
                      <div className="text-xs text-amber-800">
                          <p className="font-black uppercase tracking-tight">Atención: Factura sujeta a detracción</p>
                          <p className="mt-1">Monto a detraer: <span className="font-bold">S/ {detractionInfo.amount.toFixed(2)} ({detractionInfo.percentage}%)</span></p>
                          <p>Actividad: {detractionInfo.code} - {detractionInfo.description}</p>
                      </div>
                  </div>
                )}
            </CardContent></Card>
          <Card><CardHeader><CardTitle>Detalle</CardTitle></CardHeader>
              <CardContent className="space-y-4"><Button type="button" variant="outline" className="w-full" onClick={() => setIsProductModalOpen(true)}><Search className="mr-2 h-4 w-4" /> Buscar Producto</Button>
                {items.length > 0 ? ( <InvoiceItemsTable items={items} onItemChange={handleItemChange} onItemDelete={handleItemDelete} /> ) : ( <div className="flex flex-col items-center justify-center h-48 border-2 border-dashed rounded-lg text-muted-foreground"><Archive className="h-10 w-10 mb-2" /><span>Añada productos.</span></div> )}
              </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          {userData?.role === 'Administrador' && (<div className="space-y-2"><Label><Store className="h-4 w-4 inline mr-2"/> Tienda</Label><Select value={selectedBranchId} onValueChange={setSelectedBranchId}><SelectTrigger><SelectValue placeholder="Tienda..." /></SelectTrigger><SelectContent>{allBranches.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}</SelectContent></Select></div>)}
          <Card><CardHeader><CardTitle>Pago</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid grid-cols-2 gap-2 mt-2">{paymentMethods.map((m) => (<button key={m.id} type="button" onClick={() => handlePaymentMethodToggle(m.id)} className={cn("border rounded-lg p-2 flex flex-col items-center justify-center gap-2 transition-all h-28 w-full", selectedPayments.includes(m.id) ? "border-primary border-4 bg-primary/10" : "border-border")}><div className="relative w-full h-16"><Image src={m.logo} alt={m.label} fill className="object-contain" /></div><span className="text-xs font-semibold">{m.label}</span></button>))}</div><div className="space-y-3">{selectedPayments.map(m => (<div key={m} className="space-y-1"><Label>Monto {m}</Label><Input type="number" step="0.01" value={paymentAmounts[m] || ''} onChange={(e) => handlePaymentAmountChange(m, e.target.value)}/></div>))}</div></CardContent></Card>
           <Card><CardHeader><CardTitle>Totales</CardTitle></CardHeader><CardContent className="space-y-2">
                  <div className="flex justify-between text-sm text-muted-foreground"><span>IGV (18%):</span><span>S/ {mtoIGV.toFixed(2)}</span></div>
                  <div className="border-t my-2"></div><div className="flex justify-between font-bold text-lg"><span>TOTAL:</span><span>S/ {total.toFixed(2)}</span></div>
                  {items.length > 0 && paymentStatus && <div className={cn("flex justify-between font-bold p-2 rounded-md text-lg", paymentStatus.color)}><span>{paymentStatus.label}:</span><span className="font-mono">{paymentStatus.text}</span></div>}
            </CardContent></Card>
          <Button type="submit" className="w-full" size="lg" disabled={isEmissionButtonDisabled}>{isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : `Emitir ${type}`}</Button>
        </div>
      </form>
      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}><DialogContent className="sm:max-w-[650px]"><DialogHeader><DialogTitle>Cliente</DialogTitle></DialogHeader><ClientForm client={clientForModal} onSave={handleSaveClient} onCancel={() => setIsClientModalOpen(false)} /></DialogContent></Dialog>
      <ProductSelectionModal isOpen={isProductModalOpen} onClose={() => setIsProductModalOpen(false)} onProductSelect={handleProductSelect} tiendaId={userData?.role === 'Colaborador' ? userData.tienda_id : (selectedBranchId ? Number(selectedBranchId) : undefined)}/>
      
      {confirmationData && (<Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); }}><DialogContent className="sm:max-w-md"><DialogHeader className="items-center text-center"><div className={cn("rounded-full p-3", processingStatus === 'success' ? 'bg-green-100' : (processingStatus === 'error' || processingStatus === 'timeout') ? 'bg-red-100' : 'bg-blue-100' )}>{processingStatus === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}{processingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}{(processingStatus === 'error' || processingStatus === 'timeout') && <AlertTriangle className="h-8 w-8 text-red-500" />}</div><DialogTitle className="text-xl">{processingStatus === 'processing' ? 'Procesando...' : (processingStatus === 'success' ? 'Comprobante Aceptado' : 'Error')}</DialogTitle></DialogHeader>
            <div className="p-4 text-center"><div className="text-muted-foreground mb-4">N° <Badge variant="secondary">{confirmationData.documentNumber}</Badge></div>{processingStatus === 'error' && (
                <div className="space-y-3 rounded-md border bg-red-50/50 p-4 text-left text-sm">
                    {confirmationData.errorDetails?.estado_sunat && <p className="text-center font-bold text-destructive text-base uppercase">{confirmationData.errorDetails.estado_sunat}</p>}
                    {confirmationData.errorDetails?.mensaje_sunat && <div className="flex items-start gap-3"><MessageSquareWarning className="h-5 w-5 flex-shrink-0 text-red-500" /><div><p className="font-bold text-red-800">SUNAT:</p><p className="text-red-700">{confirmationData.errorDetails.mensaje_sunat}</p></div></div>}
                    {confirmationData.errorDetails?.analisis_detallado?.solucion_automatica && <div className="flex items-start gap-3"><ShieldCheck className="h-5 w-5 flex-shrink-0 text-green-600" /><div><p className="font-bold text-green-800">Solución:</p><p className="text-green-700">{confirmationData.errorDetails.analisis_detallado.solucion_automatica}</p></div></div>}
                </div>
            )}</div>
            <DialogFooter className="flex-col sm:flex-col gap-2">{processingStatus === 'success' && (<><Button onClick={() => handleOpenPrint('a4')} className="w-full"><FileText className="mr-2 h-4 w-4" />Imprimir A4</Button><Button variant="secondary" onClick={() => handleOpenPrint('ticket')} className="w-full"><Receipt className="mr-2 h-4 w-4" />Ticket</Button></>)}{processingStatus === 'error' && <Button onClick={handleRetrySubmit} className="w-full bg-orange-500 hover:bg-orange-600">Reintentar</Button>}<Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">Cerrar</Button></DialogFooter></DialogContent></Dialog>)}
      {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
      {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={logoForPrint} />)}
    </>
  );
}
