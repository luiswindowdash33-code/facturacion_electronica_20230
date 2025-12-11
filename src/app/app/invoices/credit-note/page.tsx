

'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Info, CalendarIcon, Archive, Loader2, CheckCircle, AlertTriangle, FileText, Receipt, Store, Code, MessageSquareWarning, ShieldCheck, FileWarning, Wallet, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn, numberToWords } from "@/lib/utils";
import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getInvoiceDetails, getCorrelative, updateCorrelative, checkForSuccess, getLatestErrorLogId, checkForNewErrorLog, registerCreditNotePayment, getAffectedDocumentInfo } from "@/app/app/invoices/actions";
import { useToast } from "@/hooks/use-toast";
import { CreditNoteItemsTable, type CreditNoteItem } from "@/components/invoices/credit-note-items-table";
import { supabaseClient } from "@/lib/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import type { Branch } from "@/app/app/empresas/sucursales/page";
import { getSunatConfig } from "@/app/app/empresas/configuracion-sunat/actions";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";


type ProcessingStatus = 'idle' | 'processing' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

type ExistingCreditNoteInfo = {
    serie_correlativo: string;
    motivo: string;
    items: any[];
};

const creditNoteMotives: { [key: string]: string } = {
    '01': 'Anulación de la operación',
    '06': 'Devolución total',
    '07': 'Devolución por ítem',
    '10': 'Otros conceptos',
};

const reimbursementMethods: { [key: string]: string } = {
  'Efectivo': 'Efectivo',
  'Tarjeta': 'Tarjeta (Reverso)',
  'Yape': 'Yape (Reverso)',
  'Plin': 'Plin (Reverso)',
  'SaldoAFavor': 'Crédito para Cliente (Saldo a favor)',
};

export default function CreditNotePage() {
    const { toast } = useToast();
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [affectedDocType, setAffectedDocType] = useState('factura');
    const [motive, setMotive] = useState<string>('');
    const [reimbursementMethod, setReimbursementMethod] = useState<string>('');

    const [searchValues, setSearchValues] = useState({ serie: '', correlativo: '' });
    const [isSearching, setIsSearching] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    
    const [affectedInvoice, setAffectedInvoice] = useState<{header: any, items: CreditNoteItem[] } | null>(null);
    const [userData, setUserData] = useState<any>(null);

    const [allBranches, setAllBranches] = useState<Branch[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>('');

    const [creditNoteSerie, setCreditNoteSerie] = useState('');
    const [creditNoteCorrelativo, setCreditNoteCorrelativo] = useState<number | null>(null);
    const [creditNoteSeriePrefix, setCreditNoteSeriePrefix] = useState('');
    const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(false);

    const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null, lastErrorId: number | null } | null>(null);
    const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>('idle');
    const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
    const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string, errorDetails?: any} | null>(null);

    const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

    const [existingCreditNotes, setExistingCreditNotes] = useState<ExistingCreditNoteInfo[]>([]);
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
    
    const total = affectedInvoice?.items.filter(item => !item.isCreditNoteItem).reduce((acc, item) => acc + (item.total_linea || 0), 0) || 0;
    const subTotal = total / 1.18;
    const igv = total - subTotal;
    const totalInWords = numberToWords(total);
    const tipoDocCod = "07";

    const fetchCorrelative = useCallback(async (user: any, docType: string, branchId: string) => {
        setIsLoadingCorrelative(true);
        setCreditNoteCorrelativo(null);
        setCreditNoteSerie('');
        setCreditNoteSeriePrefix('');

        const branch = allBranches.find(b => b.id.toString() === branchId);
        if (!branch?.serie_prefijo) {
             toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La tienda seleccionada no tiene un prefijo de serie configurado.'});
             setIsLoadingCorrelative(false);
             return;
        }

        const baseDocPrefix = docType === 'factura' ? 'FF' : 'BB';
        const finalSeriePrefix = `${baseDocPrefix}${branch.serie_prefijo}`;
        
        try {
            const result = await getCorrelative(tipoDocCod, finalSeriePrefix, branchId);
            if (result.error) throw new Error(result.error);

            let currentSerieNum = 1;
            let nextCorr = 1;
            
            if (result.data) {
                currentSerieNum = result.data.serie;
                nextCorr = result.data.correlativo_actual + 1;
            }
            
            setCreditNoteSeriePrefix(finalSeriePrefix);
            setCreditNoteSerie(String(currentSerieNum));
            setCreditNoteCorrelativo(nextCorr);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error de Correlativo', description: `No se pudo obtener el correlativo para la serie ${finalSeriePrefix}: ${error.message}`});
        } finally {
            setIsLoadingCorrelative(false);
        }
    }, [toast, allBranches]);

    useEffect(() => {
        const loadInitialData = async () => {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                try {
                    const user = JSON.parse(storedUser);
                    setUserData(user);

                    const { data: branchesData, error } = await supabaseClient.from('empresas').select('*');
                    if (error) throw new Error('No se pudieron cargar los datos de las tiendas.');
                    const branchesWithUbigeo = (branchesData || []).map(b => ({...b, ubigeo: b.razon_social || null}));
                    setAllBranches(branchesWithUbigeo);
                    
                } catch (e) {
                    toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se pudo leer la información del usuario.' });
                }
            } else {
                toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se encontró sesión activa.' });
            }
        };
        loadInitialData();
    }, [toast]);
    
    useEffect(() => {
        if (userData?.role === 'Colaborador' && userData.tienda_id && allBranches.length > 0) {
            fetchCorrelative(userData, affectedDocType, userData.tienda_id.toString());
        } else if (userData?.role === 'Administrador' && selectedBranchId && allBranches.length > 0) {
            fetchCorrelative(userData, affectedDocType, selectedBranchId);
        }
    }, [userData, affectedDocType, selectedBranchId, fetchCorrelative, allBranches]);

    useEffect(() => {
        if (motive === '01') { 
            setReimbursementMethod('Anulacion');
        } else if (motive) { 
            if (reimbursementMethod === 'Anulacion') {
                setReimbursementMethod(''); 
            }
        } else {
            setReimbursementMethod('');
        }
    }, [motive, reimbursementMethod]);


    const handleSearchInvoice = async () => {
        if (!searchValues.serie || !searchValues.correlativo) {
            toast({ variant: 'destructive', title: 'Error', description: 'Por favor ingrese la serie y el correlativo.' });
            return;
        }
        if (processingStatus !== 'idle') handleFullReset();

        setIsSearching(true);
        setAffectedInvoice(null);
        setExistingCreditNotes([]);
        const serieCorrelativo = `${searchValues.serie.toUpperCase()}-${searchValues.correlativo}`;

        try {
            const [invoiceResult, ncResult] = await Promise.all([
                getInvoiceDetails(serieCorrelativo),
                getAffectedDocumentInfo(serieCorrelativo)
            ]);
            
            if (invoiceResult.error) {
                toast({ variant: 'destructive', title: 'Error', description: invoiceResult.error });
                setIsSearching(false);
                return;
            }

            const invoiceItems = invoiceResult.data?.items || [];
            const creditNoteItems = ncResult.data?.flatMap(nc => nc.items) || [];

            const returnedQuantities: { [key: string]: number } = {};
            for (const item of creditNoteItems) {
                const code = item.codigo_producto;
                returnedQuantities[code] = (returnedQuantities[code] || 0) + Math.abs(item.cantidad);
            }

            const combinedItems: CreditNoteItem[] = invoiceItems.map(item => {
                const code = item.codigo_producto;
                const originalQty = Number(item.cantidad);
                const returnedQty = returnedQuantities[code] || 0;
                const availableQuantity = originalQty - returnedQty;

                return {
                    ...item,
                    id: `inv-${code}-${Math.random()}`,
                    cantidad: originalQty,
                    valor_unitario: Number(item.valor_unitario),
                    total_linea: Number(item.total_linea),
                    isCreditNoteItem: false,
                    creditNoteOrigin: '',
                    availableQuantity: availableQuantity, // Add available quantity
                };
            });
            
            if (ncResult.data && ncResult.data.length > 0) {
                 setExistingCreditNotes(ncResult.data);
                 setIsInfoModalOpen(true);
                 
                 ncResult.data.forEach(nc => {
                     if (nc.items && nc.items.length > 0) {
                        nc.items.forEach((item: any) => {
                             combinedItems.push({
                                 ...item,
                                 id: `nc-${item.codigo_producto}-${nc.serie_correlativo}-${Math.random()}`,
                                 cantidad: -Math.abs(Number(item.cantidad)),
                                 valor_unitario: Number(item.valor_unitario),
                                 total_linea: -Math.abs(Number(item.total_linea)),
                                 isCreditNoteItem: true, 
                                 creditNoteOrigin: nc.serie_correlativo,
                             });
                         });
                     }
                 });
            }
            
            if(invoiceResult.data){
                 setAffectedInvoice({ header: invoiceResult.data.header, items: combinedItems });
                 toast({ title: 'Comprobante encontrado', description: 'Se cargaron los datos de la factura y sus notas de crédito asociadas (si existen).' });
            }

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Inesperado', description: error.message });
        } finally {
            setIsSearching(false);
        }
    };
    
    const handleItemChange = (id: string, field: keyof CreditNoteItem, value: any) => {
        if (!affectedInvoice) return;
    
        const newItems = affectedInvoice.items.map(item => {
            if (item.id === id) {
                const updatedItem = { ...item, [field]: value };
                if (field === 'cantidad' && !item.isCreditNoteItem) {
                    const numericValue = Number(value);
                    if (!isNaN(numericValue)) {
                        // Assuming valor_unitario is per-unit price WITHOUT tax.
                        // total_linea should also be WITHOUT tax.
                        const priceWithTax = item.valor_unitario * 1.18;
                        updatedItem.total_linea = priceWithTax * numericValue;
                    }
                }
                return updatedItem;
            }
            return item;
        });
    
        setAffectedInvoice({ ...affectedInvoice, items: newItems });
    };

    const handleItemDelete = (id: string) => {
        if (affectedInvoice) {
            const newItems = affectedInvoice.items.filter(item => item.id !== id);
            setAffectedInvoice(prev => prev ? ({ ...prev, items: newItems }) : null);
        }
    };

    const handleFullReset = () => {
        setDate(new Date());
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
        setMotive('');
        setReimbursementMethod('');
        setLastSubmittedInvoice(null);
        setProcessingStatus('idle');
        setConfirmationData(null);
        setIsTicketModalOpen(false);
        setExistingCreditNotes([]);
        setIsInfoModalOpen(false);
        
        if (userData?.role === 'Administrador') {
            setSelectedBranchId('');
        }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
        
        const isReimbursementValid = motive === '01' || (motive !== '01' && !!reimbursementMethod);

        if (!affectedInvoice || !motive || !isReimbursementValid || !userData || !branchId || !creditNoteCorrelativo) {
            toast({ variant: "destructive", title: "Datos incompletos", description: "Por favor, complete todos los campos requeridos, incluyendo tienda, motivo y método de reembolso." });
            return;
        }
        setIsLoading(true);

        const sunatConfigResult = await getSunatConfig();
        if (sunatConfigResult.error || !sunatConfigResult.data) {
            toast({ variant: "destructive", title: "Error de Configuración", description: `No se encontró la configuración de SUNAT: ${sunatConfigResult.error}` });
            setIsLoading(false);
            return;
        }
        const sunatConfig = sunatConfigResult.data;

        const companyData = allBranches.find(b => b.id.toString() === branchId);
        if (!companyData) {
            toast({ variant: "destructive", title: "Error de Configuración", description: "No se pudieron cargar los datos de la empresa seleccionada." });
            setIsLoading(false);
            return;
        }

        const fullSerie = `${creditNoteSeriePrefix}${creditNoteSerie}`;
        const currentCorrelative = String(creditNoteCorrelativo).padStart(8, '0');
        const documentNumber = `${fullSerie}-${currentCorrelative}`;
        const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
        const motiveDescription = creditNoteMotives[motive] || 'ANULACION';

        const isClienteVarios = affectedInvoice.header.Ruc === '-';
        const clientUbigeo = isClienteVarios ? companyData.ubigeo : affectedInvoice.header.cliente_ubigeo;
        const clientTipoDoc = isClienteVarios ? '0' : (affectedInvoice.header.Ruc.length === 11 ? '6' : '1');
        
        const finalReimbursementMethod = motive === '01' ? 'Anulacion' : reimbursementMethod;

        const creditNoteData = {
          ublVersion: "2.1",
          tipoDoc: tipoDocCod,
          serie: fullSerie,
          correlativo: currentCorrelative,
          fechaEmision: formattedDate,
          tipDocAfectado: affectedDocType === 'factura' ? '01' : '03',
          numDocfectado: `${searchValues.serie.toUpperCase()}-${searchValues.correlativo}`,
          codMotivo: motive,
          desMotivo: motiveDescription,
          tipoMoneda: "PEN",
          client: {
            tipoDoc: clientTipoDoc,
            numDoc: isClienteVarios ? '-' : Number(affectedInvoice.header.Ruc),
            rznSocial: affectedInvoice.header.cliente_nombre,
            address: {
                ubigeo: clientUbigeo
            }
          },
          company: {
            ruc: sunatConfig.ruc,
            razonSocial: sunatConfig.razon_social,
            nombreComercial: companyData.name,
            sucursal_id: branchId,
            address: { direccion: companyData.direccion, provincia: companyData.province, departamento: companyData.department, distrito: companyData.district, ubigeo: companyData.razon_social },
          },
          mtoOperGravadas: subTotal,
          mtoIGV: igv,
          totalImpuestos: igv,
          mtoImpVenta: total,
          details: affectedInvoice.items.filter(item => !item.isCreditNoteItem).map(item => ({
            codProducto: item.codigo_producto,
            descripcion: item.descripcion_producto,
            cantidad: item.cantidad,
            unidad: "NIU",
            mtoValorUnitario: item.valor_unitario,
            mtoValorVenta: item.valor_unitario * item.cantidad,
            mtoBaseIgv: item.valor_unitario * item.cantidad,
            porcentajeIgv: 18,
            igv: item.valor_unitario * item.cantidad * 0.18,
            tipAfeIgv: 10,
            totalImpuestos: item.valor_unitario * item.cantidad * 0.18,
            mtoPrecioUnitario: item.valor_unitario * 1.18,
          })),
          legends: [ { code: "1000", value: totalInWords } ],
          payments: [{ monto: -total, metodo_pago: finalReimbursementMethod }],
          config: {
            certificado: sunatConfig.certificate_pem,
            usuario_sol: sunatConfig.sol_user,
            clave_sol: sunatConfig.sol_pass,
            entorno: sunatConfig.environment,
          }
        };

        try {
            const latestIdResult = await getLatestErrorLogId();
            const lastErrorId = latestIdResult.data ?? 0;

            const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
            if (!API_URL) {
                throw new Error("La URL del webhook de n8n no está configurada.");
            }
            const response = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creditNoteData) });
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Error en la API: ${response.status} - ${errorText}`);
            }
            
            const responseData = await response.json();
            
            setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: responseData.xml_request_base64 || null, lastErrorId });
            setProcessingStatus('processing');
            setConfirmationData({ documentNumber, documentType: 'Nota de Crédito' });
            setIsConfirmationModalOpen(true);
        } catch (error: any) {
           console.error("Error al emitir nota de crédito:", error);
           toast({ variant: "destructive", title: "Error de Conexión", description: `No se pudo conectar con el servicio de facturación: ${error.message}` });
        } finally {
            setIsLoading(false);
        }
    };
    
    useEffect(() => {
        if (!lastSubmittedInvoice || processingStatus !== 'processing') return;

        const pollInterval = 3000;
        const maxAttempts = 20;
        let attempts = 0;
        
        let intervalId: NodeJS.Timeout;

        const poll = async () => {
            if (attempts >= maxAttempts) {
                clearInterval(intervalId);
                setProcessingStatus('timeout');
                return;
            }
            attempts++;

            const successResult = await checkForSuccess(lastSubmittedInvoice.serie_correlativo);
            if (successResult.data?.sunat_success === true) {
                clearInterval(intervalId);
                const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
                await updateCorrelative(tipoDocCod, creditNoteSeriePrefix, branchId);
                
                if (motive !== '01') {
                    await registerCreditNotePayment(lastSubmittedInvoice.serie_correlativo, -total, reimbursementMethod);
                }
                
                setProcessingStatus('success');
                setLastSubmittedInvoice(prev => ({ ...prev!, xml_request_base64: successResult.data.xml_request_base64 }));
                return;
            }

            if (lastSubmittedInvoice.lastErrorId !== null) {
                const errorResult = await checkForNewErrorLog(lastSubmittedInvoice.lastErrorId);
                if (errorResult.data?.error_details) {
                    clearInterval(intervalId);
                    setProcessingStatus('error');
                    
                    let parsedError = errorResult.data.error_details;
                    try {
                         if (typeof parsedError === 'string') {
                            parsedError = JSON.parse(parsedError);
                        }
                        if (Array.isArray(parsedError)) {
                            parsedError = parsedError[0];
                        }
                    } catch(e) {
                       // If it cannot be parsed, leave it as is
                    }
                    
                    setConfirmationData(prev => ({...prev!, errorDetails: parsedError }));
                }
            }
        };

        intervalId = setInterval(poll, pollInterval);

        return () => clearInterval(intervalId);
    }, [lastSubmittedInvoice, processingStatus, userData, selectedBranchId, tipoDocCod, creditNoteSeriePrefix, affectedInvoice, motive, reimbursementMethod, total]);


    const handleCloseConfirmationModal = () => {
        setIsConfirmationModalOpen(false);
        handleFullReset();
    };

    const handleRetrySubmit = () => {
        setIsConfirmationModalOpen(false);
        setProcessingStatus('idle');
        setLastSubmittedInvoice(null);
        setConfirmationData(null);
        handleSubmit(new Event('submit') as any);
    }

    const handleAffectedDocTypeChange = (value: string) => {
        setAffectedDocType(value);
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
    };

    const onClose = () => {
        setIsConfirmationModalOpen(false);
        handleFullReset();
    }
    
    const renderErrorDetails = () => {
        const details = confirmationData?.errorDetails;
    
        if (!details) {
            return <p className="text-muted-foreground">No se recibieron detalles adicionales del error.</p>;
        }
    
        if (typeof details !== 'object' || details === null) {
            return <pre className="text-left text-xs whitespace-pre-wrap">{JSON.stringify(details, null, 2)}</pre>
        }
    
        const { estado_sunat, mensaje_sunat, analisis_detallado } = details;
    
        return (
            <div className="space-y-3 rounded-md border bg-red-50/50 p-4 text-left text-sm">
                {estado_sunat && (
                    <p className="text-center font-bold text-destructive text-base uppercase">{estado_sunat}</p>
                )}
                {mensaje_sunat && (
                    <div className="flex items-start gap-3">
                        <MessageSquareWarning className="h-5 w-5 flex-shrink-0 text-red-500" />
                        <div>
                            <p className="font-bold text-red-800">Mensaje de SUNAT:</p>
                            <p className="text-red-700">{mensaje_sunat}</p>
                        </div>
                    </div>
                )}
                 {analisis_detallado?.codigo_sunat && (
                    <div className="flex items-start gap-3">
                        <Code className="h-5 w-5 flex-shrink-0 text-red-500" />
                        <div>
                            <p className="font-bold text-red-800">Código de Error:</p>
                            <p className="text-red-700">{analisis_detallado.codigo_sunat}</p>
                        </div>
                    </div>
                )}
                {analisis_detallado?.categoria && (
                    <div className="flex items-start gap-3">
                        <FileWarning className="h-5 w-5 flex-shrink-0 text-amber-600" />
                        <div>
                            <p className="font-bold text-amber-800">Categoría:</p>
                            <p className="text-amber-700">{analisis_detallado.categoria}</p>
                        </div>
                    </div>
                )}
                {analisis_detallado?.solucion_automatica && (
                    <div className="flex items-start gap-3">
                        <ShieldCheck className="h-5 w-5 flex-shrink-0 text-green-600" />
                        <div>
                            <p className="font-bold text-green-800">Posible Solución:</p>
                            <p className="text-green-700">{analisis_detallado.solucion_automatica}</p>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
      <div className="flex flex-col gap-4 p-4 md:p-8">
       <header>
         <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="/app/invoices">Comprobantes</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Nota de Crédito</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-3xl font-bold tracking-tight mt-4">Nueva Nota de Crédito</h1>
      </header>
        <>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Documento a Modificar</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
                                <div className="space-y-2">
                                    <Label htmlFor="affected-doc-type">Tipo Doc.</Label>
                                    <Select value={affectedDocType} onValueChange={handleAffectedDocTypeChange} disabled={isLoading || processingStatus !== 'idle'}>
                                        <SelectTrigger id="affected-doc-type"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="factura">Factura</SelectItem>
                                            <SelectItem value="boleta">Boleta</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2 lg:col-span-2">
                                    <Label htmlFor="affected-document">Serie y Correlativo</Label>
                                    <div className="flex gap-2">
                                        <Input id="affected-serie" placeholder="F001" value={searchValues.serie} onChange={(e) => setSearchValues(prev => ({ ...prev, serie: e.target.value }))} disabled={isLoading || processingStatus !== 'idle'} />
                                        <Input id="affected-correlativo" placeholder="12345" value={searchValues.correlativo} onChange={(e) => setSearchValues(prev => ({ ...prev, correlativo: e.target.value }))} disabled={isLoading || processingStatus !== 'idle'} />
                                        <Button type="button" variant="outline" size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0" onClick={handleSearchInvoice} disabled={isSearching || isLoading || processingStatus !== 'idle'}>
                                            {isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4 items-end">
                                <div className="space-y-2">
                                    <Label htmlFor="motive">Motivo de Emisión</Label>
                                    <Select value={motive} onValueChange={setMotive} disabled={isLoading || processingStatus !== 'idle' || !affectedInvoice}>
                                        <SelectTrigger id="motive"><SelectValue placeholder="Seleccione un motivo" /></SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(creditNoteMotives).map(([code, description]) => ( <SelectItem key={code} value={code}>{description}</SelectItem> ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="reimbursementMethod">Gestión de Reembolso</Label>
                                    <Select value={reimbursementMethod} onValueChange={setReimbursementMethod} required disabled={isLoading || processingStatus !== 'idle' || motive === '01' || !motive}>
                                        <SelectTrigger id="reimbursementMethod">
                                            <SelectValue placeholder={motive === '01' ? 'Anulación (Automático)' : "Seleccionar reembolso..."} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(reimbursementMethods).map(([key, label]) => ( <SelectItem key={key} value={key}>{label}</SelectItem> ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Datos del Cliente</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <Label htmlFor="client-name">Cliente</Label>
                                    <Input id="client-name" readOnly value={affectedInvoice?.header?.cliente_nombre || ''} className="bg-muted/50"/>
                                </div>
                                <div>
                                    <Label htmlFor="client-doc">RUC/DNI</Label>
                                    <Input id="client-doc" readOnly value={affectedInvoice?.header?.Ruc || ''} className="bg-muted/50"/>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader><CardTitle>Ítems a Devolver/Anular</CardTitle></CardHeader>
                        <CardContent>
                        {affectedInvoice?.items && affectedInvoice.items.length > 0 ? (
                            <CreditNoteItemsTable items={affectedInvoice.items} onItemChange={handleItemChange} onItemDelete={handleItemDelete} />
                        ) : (
                            <div className="flex flex-col items-center justify-center text-center h-48 border-2 border-dashed rounded-lg">
                                <Archive className="h-10 w-10 text-muted-foreground mb-4" />
                                <p className="text-muted-foreground">Busque un comprobante para cargar sus productos.</p>
                            </div>
                        )}
                        </CardContent>
                    </Card>
                </div>
                <div className="space-y-6">
                    {userData?.role === 'Administrador' && (
                         <div className="space-y-2">
                            <Label htmlFor="branch-select" className="flex items-center gap-2"><Store className="h-4 w-4"/> Emitir desde Tienda</Label>
                            <Select value={selectedBranchId} onValueChange={setSelectedBranchId} required disabled={isLoading || processingStatus !== 'idle'}>
                                <SelectTrigger id="branch-select" className="w-full">
                                    <SelectValue placeholder="Seleccione una tienda..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <Card>
                        <CardHeader><CardTitle>Datos de Emisión</CardTitle></CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                            <div className="space-y-2">
                                <Label htmlFor="date">Fecha de Emisión</Label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button type="button" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")} disabled={isLoading || processingStatus !== 'idle'}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {date ? format(date, "dd/MM/yyyy") : <span>Seleccionar fecha</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={date} onSelect={setDate} initialFocus /></PopoverContent>
                                </Popover>
                            </div>
                            <div className="space-y-2">
                                <Label>Serie y Correlativo</Label>
                                <div className="flex gap-2">
                                    <Input value={isLoadingCorrelative ? 'Cargando...' : (creditNoteSerie ? `${creditNoteSeriePrefix}${creditNoteSerie}` : '—')} readOnly className="bg-muted/50"/>
                                    <Input value={isLoadingCorrelative ? '...' : (creditNoteCorrelativo ? String(creditNoteCorrelativo).padStart(8, '0') : '—')} readOnly className="bg-muted/50"/>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader><CardTitle>Totales</CardTitle></CardHeader>
                        <CardContent className="space-y-2">
                            <div className="flex justify-between text-sm"><span>Ope. Gravada:</span><span>S/ {subTotal.toFixed(2)}</span></div>
                            <div className="flex justify-between text-sm"><span>IGV (18%):</span><span>S/ {igv.toFixed(2)}</span></div>
                            <div className="border-t my-2"></div>
                            <div className="flex justify-between font-bold text-base"><span>Importe Total:</span><span>S/ {total.toFixed(2)}</span></div>
                            <p className="text-xs text-muted-foreground text-center pt-2">SON: {totalInWords}</p>
                        </CardContent>
                    </Card>
                    <div className="space-y-2">
                        <Button type="submit" className="w-full" size="lg" disabled={!affectedInvoice || isLoading || processingStatus !== 'idle'}>
                             {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</> : 'Emitir Nota de Crédito'}
                        </Button>
                    </div>
                </div>
            </form>

            <Dialog open={isInfoModalOpen} onOpenChange={setIsInfoModalOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Documento con Notas de Crédito Asociadas</DialogTitle>
                        <DialogDescription>
                            Este documento ya tiene una o más notas de crédito. A continuación se muestran los detalles.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 max-h-[60vh] overflow-y-auto">
                        <Accordion type="single" collapsible className="w-full">
                            {existingCreditNotes.map((nc, index) => (
                                <AccordionItem value={`item-${index}`} key={nc.serie_correlativo}>
                                    <AccordionTrigger>
                                        <div className="flex justify-between items-center w-full pr-4">
                                            <span className="font-mono">{nc.serie_correlativo}</span>
                                            <Badge variant="secondary">{nc.motivo}</Badge>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        <div className="px-4 py-2 bg-slate-50">
                                            <h4 className="font-semibold mb-2">Ítems Devueltos:</h4>
                                            {nc.items && nc.items.length > 0 ? (
                                                <ul className="list-disc pl-5 text-sm space-y-1">
                                                    {nc.items.map((item, i) => (
                                                        <li key={i}>{item.cantidad} x {item.descripcion_producto}</li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-sm text-muted-foreground">No se encontraron ítems detallados en esta nota de crédito.</p>
                                            )}
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setIsInfoModalOpen(false)}>Entendido</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {confirmationData && (
                <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); setIsConfirmationModalOpen(isOpen); }}>
                    <DialogContent className="sm:max-w-md" onInteractOutside={(e) => { if (processingStatus === 'processing') e.preventDefault(); }}>
                        <DialogHeader className="items-center text-center">
                            <div className={cn("rounded-full p-3", processingStatus === 'success' ? 'bg-green-100' : (processingStatus === 'error' || processingStatus === 'timeout') ? 'bg-red-100' : 'bg-blue-100' )}>
                                {processingStatus === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}
                                {processingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}
                                {(processingStatus === 'error' || processingStatus === 'timeout') && <AlertTriangle className="h-8 w-8 text-red-500" />}
                            </div>
                            <DialogTitle className="text-xl">
                                {processingStatus === 'processing' && 'Procesando Nota de Crédito'}
                                {processingStatus === 'success' && 'Nota de Crédito Aceptada'}
                                {(processingStatus === 'error' || processingStatus === 'timeout') && 'Error en el Procesamiento'}
                            </DialogTitle>
                            {processingStatus === 'error' && confirmationData.errorDetails && confirmationData.errorDetails.estado_sunat && (
                                <p className="text-lg font-semibold text-destructive">{confirmationData.errorDetails.estado_sunat}</p>
                            )}
                        </DialogHeader>
                        <div className="p-4 space-y-4 text-center">
                            <div className="text-muted-foreground">{confirmationData.documentType} N° <Badge variant="secondary" className="text-base">{confirmationData.documentNumber}</Badge></div>
                           {processingStatus === 'processing' && <p className="text-muted-foreground">Enviando a SUNAT y esperando respuesta...</p>}
                           {processingStatus === 'success' && <p className="text-green-600 font-semibold">¡El comprobante fue aceptado por SUNAT y el pago/anulación fue registrado!</p>}
                           {processingStatus === 'timeout' && <p className="text-amber-600 font-semibold">No se recibió respuesta de SUNAT. El comprobante puede ser válido. Revise en consultas.</p>}
                           {processingStatus === 'error' && renderErrorDetails()}
                        </div>
                        <DialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2">
                             {processingStatus === 'success' && (
                                <>
                                    <Button onClick={() => setIsInvoiceModalOpen(true)} className="w-full"><FileText className="mr-2 h-4 w-4" />Imprimir A4</Button>
                                    <Button variant="secondary" onClick={() => setIsTicketModalOpen(true)} className="w-full"><Receipt className="mr-2 h-4 w-4" />Imprimir Ticket</Button>
                                </>
                             )}
                             {processingStatus === 'error' && (
                                 <Button onClick={handleRetrySubmit} className="w-full bg-orange-500 hover:bg-orange-600">Reintentar Envío</Button>
                             )}
                            <Button onClick={onClose} variant="outline" className="w-full">Finalizar y Crear Otra</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
            {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={null} />)}
        </>
      </div>
    );
}
