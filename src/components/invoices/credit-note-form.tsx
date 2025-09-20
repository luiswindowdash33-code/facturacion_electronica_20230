'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Info, CalendarIcon, Archive, Loader2, CheckCircle, AlertTriangle, FileText, Receipt } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { cn, numberToWords } from "@/lib/utils";
import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getInvoiceDetails } from "@/app/(app)/invoices/actions";
import { useToast } from "@/hooks/use-toast";
import { CreditNoteItemsTable, type CreditNoteItem } from "./credit-note-items-table";
import { supabaseClient } from "@/lib/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { TicketDialog } from './ticket-dialog';

type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';


const creditNoteMotives: { [key: string]: string } = {
    '01': 'Anulación de la operación',
    '06': 'Devolución total',
    '07': 'Devolución por ítem',
    '10': 'Otros conceptos',
};

async function getCreditNoteCorrelative(tipoDocCod: string, finalSeriePrefix: string, activeBranchId: string) {
    try {
        const { data, error } = await supabaseClient
            .from('series_correlativos')
            .select('serie, correlativo_actual')
            .eq('tipo_documento', tipoDocCod)
            .eq('serie_prefijo', finalSeriePrefix)
            .eq('sucursal_id', activeBranchId)
            .single();

        if (error && error.code !== 'PGRST116') {
            throw new Error(`Error de Supabase al obtener correlativo de NC: ${error.message}`);
        }
        return { data, error: null }; 
    } catch (e: any) {
        console.error("Excepción en getCreditNoteCorrelative:", e);
        return { data: null, error: e.message };
    }
}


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

export function CreditNoteForm() {
    const { toast } = useToast();
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [affectedDocType, setAffectedDocType] = useState('factura');
    const [creditNoteSeriePrefix, setCreditNoteSeriePrefix] = useState('');
    const [creditNoteSerie, setCreditNoteSerie] = useState('');
    const [creditNoteCorrelativo, setCreditNoteCorrelativo] = useState<number | null>(null);
    const [motive, setMotive] = useState<string>('');

    const [searchValues, setSearchValues] = useState({ serie: '', correlativo: '' });
    const [isSearching, setIsSearching] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(true);
    
    const [affectedInvoice, setAffectedInvoice] = useState<{header: any, items: CreditNoteItem[] } | null>(null);
    const [userData, setUserData] = useState<any>(null);

    const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
    const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
    const [printablePdfUrl, setPrintablePdfUrl] = useState<string | null>(null);
    const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
    const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string} | null>(null);
    const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
    
    const subTotal = affectedInvoice?.items.reduce((acc, item) => acc + (item.total_linea || 0), 0) || 0;
    const igv = subTotal * 0.18;
    const total = subTotal + igv;
    const totalInWords = numberToWords(total);
    const tipoDocCod = "07";
    
    const fetchCorrelative = useCallback(async (user: any, docType: string) => {
        setIsLoadingCorrelative(true);
        setCreditNoteCorrelativo(null);
        setCreditNoteSerie('');
        setCreditNoteSeriePrefix('');

        if (!user || !user.tienda_id || !user.empresas?.serie_prefijo) {
            toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se pudo identificar la tienda o el prefijo del usuario.' });
            setIsLoadingCorrelative(false);
            return;
        }

        const activeBranchId = user.tienda_id;
        const branchSeriePrefijo = user.empresas.serie_prefijo;
        
        const baseDocPrefix = docType === 'factura' ? 'FF' : 'BB';
        const finalSeriePrefix = `${baseDocPrefix}${branchSeriePrefijo}`;

        try {
            const { data, error } = await getCreditNoteCorrelative(tipoDocCod, finalSeriePrefix, activeBranchId);
            if (error) throw new Error(error);
            
            let currentSerie = 1;
            let nextCorrelative = 1;

            if (data) { 
                currentSerie = data.serie;
                nextCorrelative = data.correlativo_actual + 1;
            }
            
            setCreditNoteSeriePrefix(finalSeriePrefix);
            setCreditNoteSerie(String(currentSerie));
            setCreditNoteCorrelativo(nextCorrelative);

        } catch(e: any) {
            toast({ variant: 'destructive', title: 'Error', description: `No se pudo obtener el correlativo de la Nota de Crédito: ${e.message}` });
            console.error("Detalle del error en fetchCorrelative:", e);
        } finally {
            setIsLoadingCorrelative(false);
        }
    }, [toast]);

    // EFECTO 1: Se ejecuta UNA SOLA VEZ para cargar los datos del usuario.
    useEffect(() => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            try {
                const user = JSON.parse(storedUser);
                setUserData(user);
            } catch (e) {
                toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se pudo leer la información del usuario.' });
            }
        } else {
            toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se encontró sesión activa.' });
        }
    }, [toast]); // Solo depende de 'toast' que es estable, por lo que solo se ejecuta al inicio.


    // EFECTO 2: Reacciona cuando 'userData' o 'affectedDocType' cambian.
    useEffect(() => {
        // Solo si YA tenemos datos del usuario, procedemos a buscar el correlativo.
        if (userData) {
            fetchCorrelative(userData, affectedDocType);
        }
    }, [userData, affectedDocType, fetchCorrelative]);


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
                setAffectedInvoice(null);
                return;
            }

            if (result.data) {
                const parsedItems = result.data.items.map(item => ({
                    ...item,
                    cantidad: Number(item.cantidad),
                    valor_unitario: Number(item.valor_unitario),
                    total_linea: Number(item.cantidad) * Number(item.valor_unitario)
                }));
                
                setAffectedInvoice({ 
                    header: result.data.header, 
                    items: parsedItems 
                });

                toast({ title: 'Comprobante encontrado', description: 'Se cargaron los datos del comprobante.' });
            }

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Inesperado', description: error.message });
            setAffectedInvoice(null);
        } finally {
            setIsSearching(false);
        }
    };
    
    const handleItemChange = (id: string, field: keyof CreditNoteItem, value: any) => {
        // Not used for now as fields are read-only
    };

    const handleItemDelete = (id: string) => {
        if (affectedInvoice) {
            const newItems = affectedInvoice.items.filter(item => item.codigo_producto !== id);
             const newSubtotal = newItems.reduce((acc, item) => acc + (item.total_linea || 0), 0);
            
            setAffectedInvoice(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    items: newItems,
                    header: {
                        ...prev.header,
                        subtotal: newSubtotal,
                        igv: newSubtotal * 0.18,
                        total: newSubtotal * 1.18
                    }
                }
            });
        }
    };

    const handleFullReset = () => {
        setDate(new Date());
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
        setMotive('');
        setLastSubmittedInvoice(null);
        setPollingStatus('idle');
        setPrintablePdfUrl(null);
        setConfirmationData(null);
        setIsTicketModalOpen(false);
        if (userData) {
            fetchCorrelative(userData, affectedDocType);
        }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();

        if (!creditNoteCorrelativo || !creditNoteSerie || !affectedInvoice || !motive || !userData) {
            toast({ variant: "destructive", title: "Datos incompletos", description: "Por favor, complete todos los campos requeridos." });
            return;
        }
        setIsLoading(true);

        const activeBranchId = userData.tienda_id;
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

        const fullSerie = `${creditNoteSeriePrefix}${String(creditNoteSerie)}`;
        
        const formattedDate = date ? new Date(date).toISOString() : new Date().toISOString();
        const currentCorrelative = String(creditNoteCorrelativo);
        const documentNumber = `${fullSerie}-${currentCorrelative}`;
        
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
            ruc: Number(companyData.ruc),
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
          mtoOperGravadas: subTotal,
          mtoIGV: igv,
          totalImpuestos: igv,
          mtoImpVenta: total,
          details: affectedInvoice.items.map(item => {
            const itemSubTotal = item.total_linea;
            const itemIgv = itemSubTotal * 0.18;
            const precioUnitarioConIgv = item.valor_unitario * 1.18;
            return {
              codProducto: item.codigo_producto,
              descripcion: item.descripcion_producto,
              cantidad: item.cantidad,
              unidad: "NIU",
              mtoValorUnitario: item.valor_unitario,
              mtoValorVenta: itemSubTotal,
              mtoBaseIgv: itemSubTotal,
              porcentajeIgv: 18,
              igv: itemIgv,
              tipAfeIgv: 10,
              totalImpuestos: itemIgv,
              mtoPrecioUnitario: precioUnitarioConIgv,
            };
          }),
          legends: [ { code: "1000", value: totalInWords } ],
        };

        try {
            const API_URL = 'http://localhost:5678/webhook-test/dd77704d-bcb1-4e23-84d1-11fd702b8392';
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(creditNoteData),
            });

            if (!response.ok) {
                const errorBody = await response.text();
                throw new Error(`Error en la API de n8n: ${response.status} - ${errorBody}`);
            }

            const responseData = await response.json();

            await updateCorrelative(
                creditNoteData.tipoDoc,
                creditNoteSeriePrefix,
                activeBranchId
            );

            setLastSubmittedInvoice({ 
                serie_correlativo: documentNumber,
                xml_request_base64: responseData.xml_request_base64 || null, 
            });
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
            title: "Error Crítico al Emitir",
            description: error.message || "No se pudo completar la operación.",
          });
        } finally {
            setIsLoading(false);
        }
    };
    
    useEffect(() => {
        if (!lastSubmittedInvoice || pollingStatus !== 'polling') return;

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

                if (error) throw error;
                if (data) {
                    if (data.sunat_success === true) {
                        setPollingStatus('success');
                        setPrintablePdfUrl(data.pdf_url);
                        setLastSubmittedInvoice(prev => ({ ...prev!, xml_request_base64: data.xml_request_base64 }));
                        clearInterval(intervalId);
                    } else if (data.sunat_success === false) {
                        setPollingStatus('error');
                        clearInterval(intervalId);
                    }
                }
            } catch (e) {
                setPollingStatus('error');
                clearInterval(intervalId);
            }
            if (attempts >= maxAttempts) {
                setPollingStatus('timeout');
                clearInterval(intervalId);
            }
        }, pollInterval);

        return () => clearInterval(intervalId);
    }, [lastSubmittedInvoice, pollingStatus]);

    const handleCloseConfirmationModal = () => {
        setIsConfirmationModalOpen(false);
        if(pollingStatus !== 'polling') {
            handleFullReset();
        }
    };

    const handleAffectedDocTypeChange = (value: string) => {
        setAffectedDocType(value);
        setAffectedInvoice(null);
        setSearchValues({ serie: '', correlativo: '' });
    };

    const fullCreditNoteSerie = `${creditNoteSeriePrefix}${String(creditNoteSerie)}`;

    return (
        <>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardContent className="p-6 space-y-4">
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
                        <CardContent className="p-6">
                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-end">
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="affected-doc-type">Tipo Doc.</Label>
                                    <Select value={affectedDocType} onValueChange={handleAffectedDocTypeChange} disabled={isLoading || pollingStatus !== 'idle'}>
                                        <SelectTrigger id="affected-doc-type">
                                            <SelectValue />
                                        </SelectTrigger>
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
                                        <Input id="affected-correlative" placeholder="Correlativo" value={searchValues.correlativo} onChange={(e) => setSearchValues(prev => ({ ...prev, correlativo: e.target.value }))} disabled={isLoading || pollingStatus !== 'idle'} />
                                        <Button type="button" variant="outline" size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0" onClick={handleSearchInvoice} disabled={isSearching || isLoading || pollingStatus !== 'idle'}>
                                            {isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}
                                        </Button>
                                    </div>
                                </div>
                                <div className="space-y-2 lg:col-span-2">
                                    <Label htmlFor="motive">Motivo</Label>
                                    <Select value={motive} onValueChange={setMotive} disabled={isLoading || pollingStatus !== 'idle'}>
                                        <SelectTrigger id="motive">
                                            <SelectValue placeholder="Seleccione un motivo" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(creditNoteMotives).map(([code, description]) => (
                                                <SelectItem key={code} value={code}>{description}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent className="p-6">
                        {affectedInvoice?.items && affectedInvoice.items.length > 0 ? (
                                <CreditNoteItemsTable
                                    items={affectedInvoice.items}
                                    onItemChange={handleItemChange}
                                    onItemDelete={handleItemDelete}
                                />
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
                        <CardContent className="p-6 space-y-4">
                            <div className="space-y-2">
                                <Label>Serie y Correlativo</Label>
                                <div className="flex gap-2">
                                    <Input value={isLoadingCorrelative ? 'Cargando...' : fullCreditNoteSerie} readOnly className="bg-muted/50" />
                                    <Input value={creditNoteCorrelativo !== null ? String(creditNoteCorrelativo) : '...'} readOnly className="bg-muted/50" />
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
                            <p className="text-xs text-muted-foreground text-center pt-2">SON: {totalInWords}</p>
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
                        <Button type="submit" className="w-full" size="lg" disabled={!affectedInvoice || isLoading || pollingStatus !== 'idle' || isLoadingCorrelative}>
                             {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando...</> : 'Emitir Nota de Crédito'}
                        </Button>
                    </div>
                </div>
            </form>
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
                                            <p className='text-xs text-muted-foreground font-normal'>El comprobante puede ser válido. Revise en la sección de consultas.</p>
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
              />
            )}
        </>
    );
}
