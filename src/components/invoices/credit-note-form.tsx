
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Info, CalendarIcon, Archive, Loader2, CheckCircle, AlertTriangle, FileText, Receipt, Store } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { cn, numberToWords } from "@/lib/utils";
import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getInvoiceDetails, getCorrelative } from "@/app/(app)/invoices/actions";
import { useToast } from "@/hooks/use-toast";
import { CreditNoteItemsTable, type CreditNoteItem } from "./credit-note-items-table";
import { supabaseClient } from "@/lib/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { TicketDialog } from './ticket-dialog';
import { InvoiceDialog } from './invoice-dialog';
import type { Branch } from "@/app/(app)/empresas/page";
import { getSunatConfig } from "@/app/(app)/empresas/configuracion-sunat/actions";

type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

const creditNoteMotives: { [key: string]: string } = {
    '01': 'Anulación de la operación',
    '06': 'Devolución total',
    '07': 'Devolución por ítem',
    '10': 'Otros conceptos',
};

async function updateCorrelative(tipo_documento: string, serie_prefijo: string, sucursal_id: string) {
    try {
        const { error: rpcError } = await supabaseClient.rpc('actualizar_correlativo', {
            p_tipo_documento: tipo_documento,
            p_serie_prefijo: serie_prefijo,
            p_sucursal_id: sucursal_id,
        });
        if (rpcError) throw new Error(`Error al actualizar correlativo: ${rpcError.message}`);
        return { success: true };
    } catch (error: any) {
        console.error("Error al actualizar correlativo en Supabase:", error);
        throw new Error(`Error al actualizar correlativo: ${error.message}`);
    }
}

export function CreditNoteForm() {
    const { toast } = useToast();
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [affectedDocType, setAffectedDocType] = useState('factura');
    const [motive, setMotive] = useState<string>('');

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

    const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
    const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
    const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
    const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string} | null>(null);
    const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    
    const subTotal = affectedInvoice?.items.reduce((acc, item) => acc + (item.total_linea || 0), 0) || 0;
    const igv = subTotal * 0.18;
    const total = subTotal + igv;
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
    }, [toast, allBranches, tipoDocCod]);

    useEffect(() => {
        const loadInitialData = async () => {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                try {
                    const user = JSON.parse(storedUser);
                    setUserData(user);

                    const { data: branchesData, error } = await supabaseClient.from('empresas').select('*');
                    if (error) throw new Error('No se pudieron cargar los datos de las tiendas.');
                    setAllBranches(branchesData || []);
                    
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


    const handleSearchInvoice = async () => {
        if (!searchValues.serie || !searchValues.correlativo) {
            toast({ variant: 'destructive', title: 'Error', description: 'Por favor ingrese la serie y el correlativo.' });
            return;
        }
        if (pollingStatus !== 'idle') handleFullReset();

        setIsSearching(true);
        setAffectedInvoice(null);
        const serieCorrelativo = `${searchValues.serie.toUpperCase()}-${searchValues.correlativo}`;

        try {
            const result = await getInvoiceDetails(serieCorrelativo);
            if (result.error) {
                toast({ variant: 'destructive', title: 'Error', description: result.error });
                return;
            }
            if (result.data) {
                const parsedItems = result.data.items.map(item => ({
                    ...item,
                    cantidad: Number(item.cantidad),
                    valor_unitario: Number(item.valor_unitario),
                    total_linea: Number(item.cantidad) * Number(item.valor_unitario)
                }));
                setAffectedInvoice({ header: result.data.header, items: parsedItems });
                toast({ title: 'Comprobante encontrado', description: 'Se cargaron los datos del comprobante.' });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Inesperado', description: error.message });
        } finally {
            setIsSearching(false);
        }
    };
    
    const handleItemDelete = (id: string) => {
        if (affectedInvoice) {
            const newItems = affectedInvoice.items.filter(item => item.codigo_producto !== id);
            const newSubtotal = newItems.reduce((acc, item) => acc + (item.total_linea || 0), 0);
            setAffectedInvoice(prev => prev ? ({ ...prev, items: newItems, header: { ...prev.header, subtotal: newSubtotal, igv: newSubtotal * 0.18, total: newSubtotal * 1.18 } }) : null);
        }
    };

    const handleFullReset = () => {
        setDate(new Date());
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
        setMotive('');
        setLastSubmittedInvoice(null);
        setPollingStatus('idle');
        setConfirmationData(null);
        setIsTicketModalOpen(false);
        
        if (userData?.role === 'Administrador') {
            setSelectedBranchId('');
        }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
        if (!affectedInvoice || !motive || !userData || !branchId || !creditNoteCorrelativo) {
            toast({ variant: "destructive", title: "Datos incompletos", description: "Por favor, complete todos los campos requeridos, incluyendo la tienda." });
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
        
        const creditNoteData = {
          ublVersion: "2.1",
          tipoDoc: tipoDocCod,
          serie: fullSerie,
          correlativo: currentCorrelativo,
          fechaEmision: formattedDate,
          tipDocAfectado: affectedDocType === 'factura' ? '01' : '03',
          numDocfectado: `${searchValues.serie.toUpperCase()}-${searchValues.correlativo}`,
          codMotivo: motive,
          desMotivo: motiveDescription,
          tipoMoneda: "PEN",
          client: {
            tipoDoc: affectedInvoice.header.Ruc.length === 11 ? '6' : '1',
            numDoc: Number(affectedInvoice.header.Ruc),
            rznSocial: affectedInvoice.header.cliente_nombre,
          },
          company: {
            ruc: sunatConfig.ruc,
            razonSocial: sunatConfig.razon_social,
            nombreComercial: companyData.name,
            sucursal_id: branchId,
            address: { direccion: companyData.direccion, provincia: companyData.province, departamento: companyData.department, distrito: companyData.district, ubigueo: "150101" },
          },
          mtoOperGravadas: subTotal,
          mtoIGV: igv,
          totalImpuestos: igv,
          mtoImpVenta: total,
          details: affectedInvoice.items.map(item => ({
            codProducto: item.codigo_producto,
            descripcion: item.descripcion_producto,
            cantidad: item.cantidad,
            unidad: "NIU",
            mtoValorUnitario: item.valor_unitario,
            mtoValorVenta: item.total_linea,
            mtoBaseIgv: item.total_linea,
            porcentajeIgv: 18,
            igv: item.total_linea * 0.18,
            tipAfeIgv: 10,
            totalImpuestos: item.total_linea * 0.18,
            mtoPrecioUnitario: item.valor_unitario * 1.18,
          })),
          legends: [ { code: "1000", value: totalInWords } ],
          config: {
            certificate_pem: sunatConfig.certificate_pem,
            sol_user: sunatConfig.sol_user,
            sol_pass: sunatConfig.sol_pass,
            environment: sunatConfig.environment,
            logo_base64: sunatConfig.logo_base64,
          }
        };

        try {
            const API_URL = 'http://localhost:5678/webhook-test/e831b055-5695-43d3-a67c-28e1581538b6';
            const response = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creditNoteData) });
            if (!response.ok) throw new Error(`Error en la API: ${response.status} - ${await response.text()}`);
            
            const responseData = await response.json();
            await updateCorrelative(creditNoteData.tipoDoc, creditNoteSeriePrefix, branchId);

            setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: responseData.xml_request_base64 || null });
            setPollingStatus('polling');
            setConfirmationData({ documentNumber, documentType: 'Nota de Crédito' });
            setIsConfirmationModalOpen(true);
        } catch (error: any) {
           console.error("Error al emitir nota de crédito:", error);
           setPollingStatus('error');
           toast({ variant: "destructive", title: "Error Crítico al Emitir", description: error.message || "No se pudo completar la operación." });
        } finally {
            setIsLoading(false);
        }
    };
    
    useEffect(() => {
        if (!lastSubmittedInvoice || pollingStatus !== 'polling') return;
        let attempts = 0;
        const maxAttempts = 10, pollInterval = 3000;
        const intervalId = setInterval(async () => {
            attempts++;
            try {
                const { data, error } = await supabaseClient.from('FACTURACION_SUNAT').select('sunat_success, xml_request_base64').eq('serie_correlativo', lastSubmittedInvoice.serie_correlativo).maybeSingle();
                if (error) throw error;
                if (data) {
                    if (data.sunat_success === true) {
                        setPollingStatus('success');
                        setLastSubmittedInvoice(prev => ({ ...prev!, xml_request_base64: data.xml_request_base64 }));
                        clearInterval(intervalId);
                    } else if (data.sunat_success === false) {
                        setPollingStatus('error');
                        clearInterval(intervalId);
                    }
                }
            } catch (e) {
                setPollingStatus('error'); clearInterval(intervalId);
            }
            if (attempts >= maxAttempts) {
                setPollingStatus('timeout'); clearInterval(intervalId);
            }
        }, pollInterval);
        return () => clearInterval(intervalId);
    }, [lastSubmittedInvoice, pollingStatus]);

    const handleCloseConfirmationModal = () => {
        setIsConfirmationModalOpen(false);
        if(pollingStatus !== 'polling') handleFullReset();
    };

    const handleAffectedDocTypeChange = (value: string) => {
        setAffectedDocType(value);
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
    };

    return (
        <>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Datos del Cliente</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <Label htmlFor="client-name">Cliente</Label>
                                    <Input id="client-name" readOnly value={affectedInvoice?.header?.cliente_nombre || ''} placeholder="Nombre o Razón Social" className="bg-muted/50"/>
                                </div>
                                <div>
                                    <Label htmlFor="client-doc">RUC/DNI</Label>
                                    <Input id="client-doc" readOnly value={affectedInvoice?.header?.Ruc || ''} placeholder="Número de documento" className="bg-muted/50"/>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Documento a Modificar</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-end">
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="affected-doc-type">Tipo Doc.</Label>
                                    <Select value={affectedDocType} onValueChange={handleAffectedDocTypeChange} disabled={isLoading || pollingStatus !== 'idle'}>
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
                                        <Input id="affected-serie" placeholder="F001" value={searchValues.serie} onChange={(e) => setSearchValues(prev => ({ ...prev, serie: e.target.value }))} disabled={isLoading || pollingStatus !== 'idle'} />
                                        <Input id="affected-correlativo" placeholder="Correlativo" value={searchValues.correlativo} onChange={(e) => setSearchValues(prev => ({ ...prev, correlativo: e.target.value }))} disabled={isLoading || pollingStatus !== 'idle'} />
                                        <Button type="button" variant="outline" size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0" onClick={handleSearchInvoice} disabled={isSearching || isLoading || pollingStatus !== 'idle'}>
                                            {isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}
                                        </Button>
                                    </div>
                                </div>
                                <div className="space-y-2 lg:col-span-2">
                                    <Label htmlFor="motive">Motivo de Emisión</Label>
                                    <Select value={motive} onValueChange={setMotive} disabled={isLoading || pollingStatus !== 'idle'}>
                                        <SelectTrigger id="motive"><SelectValue placeholder="Seleccione un motivo" /></SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(creditNoteMotives).map(([code, description]) => ( <SelectItem key={code} value={code}>{description}</SelectItem> ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader><CardTitle>Ítems a Devolver/Anular</CardTitle></CardHeader>
                        <CardContent>
                        {affectedInvoice?.items && affectedInvoice.items.length > 0 ? (
                            <CreditNoteItemsTable items={affectedInvoice.items} onItemChange={() => {}} onItemDelete={handleItemDelete} />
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
                     <Card>
                        <CardHeader>
                            <CardTitle>Datos de Emisión</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                             {userData?.role === 'Administrador' && (
                                <div className="space-y-2">
                                    <Label htmlFor="branch-select">Emitir desde Tienda</Label>
                                    <Select value={selectedBranchId} onValueChange={setSelectedBranchId} required disabled={isLoading || pollingStatus !== 'idle'}>
                                        <SelectTrigger id="branch-select" className="w-full">
                                            <SelectValue placeholder="Seleccione una tienda..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            <div className="space-y-2">
                                <Label>Serie y Correlativo</Label>
                                <div className="flex gap-2">
                                    <Input value={isLoadingCorrelative ? 'Cargando...' : (creditNoteSerie ? `${creditNoteSeriePrefix}${creditNoteSerie}` : '—')} readOnly className="bg-muted/50"/>
                                    <Input value={isLoadingCorrelative ? '...' : (creditNoteCorrelativo ? String(creditNoteCorrelativo).padStart(8, '0') : '—')} readOnly className="bg-muted/50"/>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="date">Fecha de Emisión</Label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button type="button" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")} disabled={isLoading || pollingStatus !== 'idle'}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {date ? format(date, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={date} onSelect={setDate} initialFocus /></PopoverContent>
                                </Popover>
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
                            {pollingStatus !== 'idle' && (
                              <div className="pt-2 text-sm text-center">
                                  {pollingStatus === 'polling' && (<div className="flex items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /><span>Consultando estado SUNAT...</span></div>)}
                                  {pollingStatus === 'success' && (<div className="flex items-center justify-center text-green-600 font-semibold"><CheckCircle className="mr-2 h-4 w-4" /><span>Estado: Aceptado</span></div>)}
                                  {(pollingStatus === 'error' || pollingStatus === 'timeout') && (<div className="flex items-center justify-center text-red-600 font-semibold"><AlertTriangle className="mr-2 h-4 w-4" /><span>Error en la consulta.</span></div>)}
                              </div>
                            )}
                        </CardContent>
                    </Card>
                    <div className="space-y-2">
                        <Button type="submit" className="w-full" size="lg" disabled={!affectedInvoice || isLoading || pollingStatus !== 'idle'}>
                             {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</> : 'Emitir Nota de Crédito'}
                        </Button>
                    </div>
                </div>
            </form>
            {confirmationData && (
                <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); setIsConfirmationModalOpen(isOpen); }}>
                    <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
                        <DialogHeader className="items-center text-center"><div className="rounded-full bg-blue-100 p-3"><Info className="h-8 w-8 text-blue-500" /></div><DialogTitle className="text-xl">{confirmationData.documentType} Emitida</DialogTitle></DialogHeader>
                        <div className="p-4 space-y-4">
                            <div className="flex justify-between items-center text-lg"><span className="font-medium">{confirmationData.documentType}</span><Badge variant="secondary">{confirmationData.documentNumber}</Badge></div>
                            <p className="text-center text-muted-foreground pt-2">El comprobante ha sido enviado para su procesamiento.</p>
                            {pollingStatus !== 'idle' && (
                                <div className="pt-2 text-sm text-center">
                                    {pollingStatus === 'polling' && (<div className="flex items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /><span>Consultando estado SUNAT...</span></div>)}
                                    {pollingStatus === 'success' && (<div className="flex flex-col items-center justify-center text-green-600 font-semibold"><CheckCircle className="mr-2 h-5 w-5 mb-1" /><span>¡Aceptado por SUNAT!</span></div>)}
                                    {(pollingStatus === 'error' || pollingStatus === 'timeout') && (<div className="flex flex-col items-center justify-center text-red-600 font-semibold"><AlertTriangle className="mr-2 h-5 w-5 mb-1" /><span>Error en la consulta.</span><p className='text-xs text-muted-foreground font-normal'>El comprobante puede ser válido. Revise en la sección de consultas.</p></div>)}
                                </div>
                            )}
                        </div>
                        <DialogFooter className="flex-col gap-2">
                             <Button onClick={() => setIsInvoiceModalOpen(true)} disabled={pollingStatus !== 'success' || !lastSubmittedInvoice?.xml_request_base64} className="w-full"><FileText className="mr-2 h-4 w-4" />Imprimir A4</Button>
                            <Button variant="secondary" onClick={() => setIsTicketModalOpen(true)} disabled={pollingStatus !== 'success' || !lastSubmittedInvoice?.xml_request_base64} className="w-full"><Receipt className="mr-2 h-4 w-4" />Imprimir Ticket</Button>
                            <Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">Cerrar</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
            {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
        </>
    );
}
