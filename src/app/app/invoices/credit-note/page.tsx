'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, CalendarIcon, Archive, Loader2, CheckCircle, AlertTriangle, FileText, Receipt, Store, MessageSquareWarning, ShieldCheck, FileMinus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn, numberToWords } from "@/lib/utils";
import { useState, useEffect, useCallback, useMemo } from "react";
import { format, formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { getInvoiceDetails, getCorrelative, emitInvoiceDirectly, getSunatConfig } from "@/app/app/invoices/actions";
import { useToast } from "@/hooks/use-toast";
import { supabaseClient } from "@/lib/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import type { Branch } from "@/app/app/empresas/sucursales/page";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { CreditNoteItemsTable, type CreditNoteItem } from "@/components/invoices/credit-note-items-table";

type ProcessingStatus = 'idle' | 'processing' | 'success' | 'error' | 'timeout';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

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
    const [creditNoteItems, setCreditNoteItems] = useState<CreditNoteItem[]>([]);
    const [userData, setUserData] = useState<any>(null);
    const [allBranches, setAllBranches] = useState<Branch[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>('');
    const [creditNoteSeriePrefix, setCreditNoteSeriePrefix] = useState('');
    const [creditNoteCorrelativo, setCreditNoteCorrelativo] = useState<number | null>(null);
    const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(false);
    const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
    const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>('idle');
    const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
    const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string, errorDetails?: any} | null>(null);
    const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    const [logoForPrint, setLogoForPrint] = useState<string | null>(null);
    const [sunatConfig, setSunatConfig] = useState<any>(null);

    const { total, subTotal, igv } = useMemo(() => {
        if (creditNoteItems.length === 0) return { total: 0, subTotal: 0, igv: 0 };
        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0);
        const gravadas = itemsToSubmit.reduce((acc, item) => acc + (item.cantidad * item.valor_unitario), 0);
        const currentIgv = Math.round((gravadas * 0.18) * 100) / 100;
        const currentTotal = Math.round((gravadas + currentIgv) * 100) / 100;
        return { total: currentTotal, subTotal: gravadas, igv: currentIgv };
    }, [creditNoteItems]);

    const isEmissionButtonDisabled = isLoading || (processingStatus !== 'processing' && (!affectedInvoice || !motive || (motive !== '01' && !reimbursementMethod) || total <= 0));

    const fetchCorrelative = useCallback(async (user: any, docType: string, branchId: string) => {
        if (!allBranches.length) return;
        setIsLoadingCorrelative(true); setCreditNoteCorrelativo(null); setCreditNoteSeriePrefix('');
        const branch = allBranches.find(b => b.id.toString() === branchId);
        if (!branch?.serie_prefijo) { setIsLoadingCorrelative(false); return; }
        
        // LOGICA: FF/BB + LetraSucursal + NumeroSerie (1-9)
        const basePrefix = docType === 'factura' ? 'FF' : 'BB';
        const branchChar = branch.serie_prefijo.charAt(0).toUpperCase();
        const searchPrefix = `${basePrefix}${branchChar}`; // Ej: FFS
        
        try {
            const result = await getCorrelative("07", searchPrefix, branchId);
            if (result.error) throw new Error(result.error);
            
            let serieNum = 1;
            let nCorr = 1;
            if (result.data) {
                serieNum = result.data.serie;
                nCorr = result.data.correlativo_actual + 1;
            }
            
            // FFS + 1 = FFS1 (4 caracteres exactos)
            setCreditNoteSeriePrefix(`${searchPrefix}${serieNum}`); 
            setCreditNoteCorrelativo(nCorr);
        } catch (error: any) { toast({ variant: 'destructive', title: 'Error Correlativo', description: error.message }); }
        finally { setIsLoadingCorrelative(false); }
    }, [toast, allBranches]);

    const handleFullReset = useCallback(() => {
        setDate(new Date()); setAffectedInvoice(null); setCreditNoteItems([]); setSearchValues({ serie: '', correlativo: '' }); setMotive(''); setReimbursementMethod('');
        setLastSubmittedInvoice(null); setProcessingStatus('idle'); setConfirmationData(null); setIsTicketModalOpen(false); setLogoForPrint(null);
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id?.toString();
        if (branchId) fetchCorrelative(userData, affectedDocType, branchId);
    }, [userData, affectedDocType, selectedBranchId, fetchCorrelative]);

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

    useEffect(() => {
        const loadInitialData = async () => {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                try {
                    const user = JSON.parse(storedUser); setUserData(user);
                    const [branchesResult, configResult] = await Promise.all([
                        supabaseClient.from('empresas').select('*'),
                        getSunatConfig()
                    ]);
                    if (branchesResult.error) throw new Error('No se pudieron cargar las tiendas.');
                    setAllBranches(branchesResult.data || []);
                    if (configResult.data) setSunatConfig(configResult.data);
                    if (user.role === 'Colaborador' && user.tienda_id) setSelectedBranchId(user.tienda_id.toString());
                } catch (e) { toast({ variant: 'destructive', title: 'Error de Sesión', description: 'Error al leer usuario.' }); }
            }
        };
        loadInitialData();
    }, [toast]);
    
    useEffect(() => {
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id?.toString();
        if (branchId && allBranches.length > 0) fetchCorrelative(userData, affectedDocType, branchId);
    }, [userData, affectedDocType, selectedBranchId, fetchCorrelative, allBranches]);

    useEffect(() => {
        if (motive === '01') { 
            setReimbursementMethod('Anulacion');
            if (affectedInvoice) setCreditNoteItems(prev => prev.map(i => i.isCreditNoteItem ? i : {...i, cantidad: i.originalQuantity || 0}));
        } else if (motive && reimbursementMethod === 'Anulacion') {
            setReimbursementMethod('');
        }
    }, [motive, reimbursementMethod, affectedInvoice]);

    const handleSearchInvoice = async () => {
        if (!searchValues.serie || !searchValues.correlativo) { toast({ variant: 'destructive', title: 'Error', description: 'Ingrese serie y correlativo.' }); return; }
        setIsSearching(true); setAffectedInvoice(null); setCreditNoteItems([]);
        const serieCorrelativo = `${searchValues.serie.toUpperCase()}-${searchValues.correlativo}`;
        try {
            const invoiceResult = await getInvoiceDetails(serieCorrelativo);
            if (invoiceResult.error) { toast({ variant: 'destructive', title: 'Error', description: invoiceResult.error }); return; }
            if(invoiceResult.data){
                 const { header, items, creditNoteItems: existingCNItems } = invoiceResult.data;
                 const returnedQuantities: { [key: string]: number } = {};
                 existingCNItems.forEach(cnItem => { const code = cnItem.codigo_producto; returnedQuantities[code] = (returnedQuantities[code] || 0) + Math.abs(cnItem.cantidad); });
                 const originalItems = items.map(item => { const oQ = item.cantidad || 0; const rQ = returnedQuantities[item.codigo_producto] || 0; return { ...item, id: `orig-${item.codigo_producto}`, isCreditNoteItem: false, cantidad: oQ, availableQuantity: oQ - rQ, originalQuantity: oQ, igv_type: 'Gravado - Operación Onerosa', valor_unitario: item.valor_unitario } });
                 const combined = [...originalItems, ...existingCNItems.map(cnI => ({ ...cnI, id: `cn-${cnI.serie_correlativo_factura}-${cnI.codigo_producto}`, isCreditNoteItem: true, creditNoteOrigin: cnI.serie_correlativo_factura, cantidad: -Math.abs(cnI.cantidad), valor_unitario: Math.abs(cnI.valor_unitario), total_linea: -Math.abs(cnI.total_linea), motive: cnI.motive || 'Devuelto', igv_type: 'Gravado - Operación Onerosa' }))];
                 setAffectedInvoice({ header, items: combined }); setCreditNoteItems(combined); toast({ title: 'Encontrado', description: 'Comprobante cargado.' });
            }
        } catch (error: any) { toast({ variant: 'destructive', title: 'Error', description: error.message }); }
        finally { setIsSearching(false); }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const branchIdStr = userData?.role === 'Administrador' ? selectedBranchId : String(userData?.tienda_id || '');
        if (!affectedInvoice || !motive || !branchIdStr || !creditNoteCorrelativo || !sunatConfig) { 
            toast({ variant: "destructive", title: "Incompleto", description: "Faltan datos de configuración o factura." }); 
            return; 
        }
        
        setIsLoading(true); setProcessingStatus('processing');
        const documentNumber = `${creditNoteSeriePrefix}-${String(creditNoteCorrelativo).padStart(8, '0')}`;
        setConfirmationData({ documentNumber, documentType: 'Nota de Crédito' }); setIsConfirmationModalOpen(true);
        
        const companyData = allBranches.find(b => b.id.toString() === branchIdStr);
        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0);

        const rawData = {
          tipoDoc: "07", serie: creditNoteSeriePrefix, correlativo: String(creditNoteCorrelativo).padStart(8, '0'), fechaEmision: new Date().toISOString(),
          tipDocAfectado: affectedInvoice.header.tipo_comprobante, numDocfectado: affectedInvoice.header.serie_correlativo,
          codMotivo: motive, desMotivo: creditNoteMotives[motive],
          legends: [{ code: "1000", value: numberToWords(total) }],
          client: { 
            tipoDoc: affectedInvoice.header.Ruc === '-' ? '0' : (affectedInvoice.header.Ruc.length === 11 ? '6' : '1'), 
            numDoc: affectedInvoice.header.Ruc, 
            rznSocial: affectedInvoice.header.cliente_nombre, 
            address: { direccion: '-', ubigeo: affectedInvoice.header.Ruc === '-' ? companyData?.razon_social : affectedInvoice.header.cliente_ubigeo } 
          },
          company: { 
            ruc: sunatConfig.ruc, 
            razonSocial: sunatConfig.razon_social, 
            nombreComercial: companyData?.name, 
            address: { direccion: companyData?.direccion, ubigeo: companyData?.razon_social } 
          },
          details: itemsToSubmit.map(item => ({ 
            codProducto: item.codigo_producto, 
            descripcion: item.descripcion_producto, 
            cantidad: item.cantidad, 
            mtoValorUnitario: item.valor_unitario, 
            tipAfeIgv: "10" 
          })),
          payments: [{ monto: total, metodo_pago: motive === '01' ? 'Anulacion' : reimbursementMethod }],
          config: { 
            certificado: sunatConfig.certificate_pem, 
            usuario_sol: sunatConfig.sol_user, 
            clave_sol: sunatConfig.sol_pass, 
            entorno: sunatConfig.environment 
          }
        };

        try {
            const result = await emitInvoiceDirectly(rawData, Number(branchIdStr));
            if (result.error) { 
                setProcessingStatus('error'); 
                setConfirmationData(prev => ({ ...prev!, errorDetails: { mensaje_sunat: result.error } })); 
            }
            else if (result.data?.sunat_success) { 
                setProcessingStatus('success'); 
                setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: null }); 
                if (sunatConfig.logo_base64) setLogoForPrint(sunatConfig.logo_base64);
                fetchCorrelative(userData, affectedDocType, branchIdStr); 
            }
            else { 
                setProcessingStatus('error'); 
                setConfirmationData(prev => ({ ...prev!, errorDetails: result.data })); 
            }
        } catch (error: any) { 
            setProcessingStatus('error'); 
            toast({ variant: "destructive", title: "Error", description: error.message }); 
        }
        finally { setIsLoading(false); }
    };

    const handleOpenPrint = async (printType: 'a4' | 'ticket') => {
        if (!lastSubmittedInvoice?.serie_correlativo) return;
        setIsLoading(true);
        try {
            const { data, error } = await supabaseClient.from('FACTURACION_SUNAT').select('xml_request_base64').eq('serie_correlativo', lastSubmittedInvoice.serie_correlativo).single();
            if (error || !data?.xml_request_base64) throw new Error('XML no disponible.');
            setLastSubmittedInvoice(p => ({ ...p!, xml_request_base64: data.xml_request_base64 }));
            if (printType === 'a4') setIsInvoiceModalOpen(true);
            else setIsTicketModalOpen(true);
        } catch (e: any) { toast({ variant: 'destructive', title: 'Error', description: 'No se pudo recuperar el documento para imprimir.' }); }
        finally { setIsLoading(false); }
    };

    return (
      <div className="flex flex-col gap-4 p-4 md:p-8">
       <header><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink href="/app/invoices">Comprobantes</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Nota de Crédito</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb><h1 className="text-3xl font-bold tracking-tight mt-4">Nueva Nota de Crédito</h1></header>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                <div className="md:col-span-2 space-y-6">
                    <Card><CardHeader><CardTitle>Documento a Modificar</CardTitle></CardHeader><CardContent><div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end"><div className="space-y-2"><Label>Tipo Doc.</Label><Select value={affectedDocType} onValueChange={(v) => { setAffectedDocType(v); handleFullReset(); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="factura">Factura</SelectItem><SelectItem value="boleta">Boleta</SelectItem></SelectContent></Select></div><div className="space-y-2 lg:col-span-2"><Label>Serie y Correlativo</Label><div className="flex gap-2"><Input placeholder="Serie" value={searchValues.serie} onChange={(e) => setSearchValues(prev => ({ ...prev, serie: e.target.value }))} className="uppercase" /><Input placeholder="Correlativo" value={searchValues.correlativo} onChange={(e) => setSearchValues(prev => ({ ...prev, correlativo: e.target.value }))} /><Button type="button" variant="outline" size="icon" className="bg-primary text-primary-foreground flex-shrink-0" onClick={handleSearchInvoice}>{isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}</Button></div></div></div><div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4 items-end"><div className="space-y-2"><Label>Motivo</Label><Select value={motive} onValueChange={setMotive} disabled={!affectedInvoice}><SelectTrigger><SelectValue placeholder="Motivo"/></SelectTrigger><SelectContent>{Object.entries(creditNoteMotives).map(([code, desc]) => ( <SelectItem key={code} value={code}>{desc}</SelectItem> ))}</SelectContent></Select></div><div className="space-y-2"><Label>Reembolso</Label><Select value={reimbursementMethod} onValueChange={setReimbursementMethod} disabled={!motive || motive === '01'}><SelectTrigger><SelectValue placeholder={motive === '01' ? 'Anulación' : "Reembolso..."} /></SelectTrigger><SelectContent>{Object.entries(reimbursementMethods).map(([key, label]) => ( <SelectItem key={key} value={key}>{label}</SelectItem> ))}</SelectContent></Select></div></div></CardContent></Card>
                    <Card><CardHeader><CardTitle>Datos del Cliente</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><Label>Cliente</Label><Input readOnly value={affectedInvoice?.header?.cliente_nombre || ''} className="bg-muted/50"/></div><div><Label>RUC/DNI</Label><Input readOnly value={affectedInvoice?.header?.Ruc || ''} className="bg-muted/50"/></div></div></CardContent></Card>
                    <Card><CardHeader><CardTitle>Productos</CardTitle></CardHeader><CardContent>{creditNoteItems.length > 0 ? ( <CreditNoteItemsTable items={creditNoteItems} onItemDelete={(item) => setCreditNoteItems(prev => prev.filter(i => i.id !== item.id))} /> ) : ( <div className="flex flex-col items-center justify-center h-48 border-2 border-dashed rounded-lg"><Archive className="h-10 w-10 text-muted-foreground mb-4" /><p className="text-muted-foreground">Busque un comprobante.</p></div> )}</CardContent></Card>
                </div>
                <div className="space-y-6">
                    {userData?.role === 'Administrador' && ( <div className="space-y-2"><Label><Store className="h-4 w-4 inline mr-2"/>Tienda</Label><Select value={selectedBranchId} onValueChange={setSelectedBranchId}><SelectTrigger><SelectValue placeholder="Tienda..." /></SelectTrigger><SelectContent>{allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}</SelectContent></Select></div> )}
                    <Card><CardHeader><CardTitle>Emisión</CardTitle></CardHeader><CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end"><div className="space-y-2"><Label>Fecha</Label><Popover><PopoverTrigger asChild><Button type="button" variant="outline" className="w-full text-left font-normal"><CalendarIcon className="mr-2 h-4 w-4" />{date ? format(date, "dd/MM/yyyy") : 'Fecha'}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={date} onSelect={setDate} initialFocus /></PopoverContent></Popover></div><div className="space-y-2"><Label>Número</Label><div className="flex gap-2"><Input value={isLoadingCorrelative ? '...' : (creditNoteSeriePrefix || '—')} readOnly className="bg-muted/50"/><Input value={isLoadingCorrelative ? '...' : (creditNoteCorrelativo ? String(creditNoteCorrelativo).padStart(8, '0') : '—')} readOnly className="bg-muted/50"/></div></div></CardContent></Card>
                    <Card><CardHeader><CardTitle>Totales</CardTitle></CardHeader><CardContent className="space-y-2"><div className="flex justify-between text-sm"><span>Base:</span><span>S/ {subTotal.toFixed(2)}</span></div><div className="flex justify-between text-sm"><span>IGV (18%):</span><span>S/ {igv.toFixed(2)}</span></div><div className="border-t my-2"></div><div className="flex justify-between font-bold text-base"><span>TOTAL:</span><span>S/ {total.toFixed(2)}</span></div></CardContent></Card>
                    <Button type="submit" className="w-full" size="lg" disabled={isEmissionButtonDisabled}>{isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Emitir Nota de Crédito'}</Button>
                </div>
            </form>
            {confirmationData && ( <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); }}><DialogContent className="sm:max-w-md"><DialogHeader className="items-center text-center"><div className={cn("rounded-full p-3", processingStatus === 'success' ? 'bg-green-100' : (processingStatus === 'error' || processingStatus === 'timeout') ? 'bg-red-100' : 'bg-blue-100' )}>{processingStatus === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}{processingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}{(processingStatus === 'error' || processingStatus === 'timeout') && <AlertTriangle className="h-8 w-8 text-red-500" />}</div><DialogTitle className="text-xl">{processingStatus === 'processing' ? 'Procesando...' : (processingStatus === 'success' ? 'Aceptada' : 'Error')}</DialogTitle></DialogHeader><div className="p-4 text-center"><div className="text-muted-foreground mb-4">N° <Badge variant="secondary">{confirmationData.documentNumber}</Badge></div>{processingStatus === 'error' && (
                <div className="space-y-3 rounded-md border bg-red-50/50 p-4 text-left text-sm">
                    {confirmationData.errorDetails?.estado_sunat && <p className="font-bold text-destructive uppercase text-center">{confirmationData.errorDetails.estado_sunat}</p>}
                    {confirmationData.errorDetails?.mensaje_sunat && <div className="flex items-start gap-3"><MessageSquareWarning className="h-5 w-5 flex-shrink-0 text-red-500" /><div><p className="font-bold text-red-800">SUNAT:</p><p className="text-red-700">{confirmationData.errorDetails.mensaje_sunat}</p></div></div>}
                    {confirmationData.errorDetails?.analisis_detallado?.solucion_automatica && <div className="flex items-start gap-3"><ShieldCheck className="h-5 w-5 flex-shrink-0 text-green-600" /><div><p className="font-bold text-green-800">Solución:</p><p className="text-green-700">{confirmationData.errorDetails.analisis_detallado.solucion_automatica}</p></div></div>}
                </div>
            )}</div><DialogFooter className="flex-col sm:flex-col gap-2">{processingStatus === 'success' && (<><Button onClick={() => handleOpenPrint('a4')} className="w-full"><FileText className="mr-2 h-4 w-4" />Imprimir A4</Button><Button variant="secondary" onClick={() => handleOpenPrint('ticket')} className="w-full"><Receipt className="mr-2 h-4 w-4" />Ticket</Button></>)}{processingStatus === 'error' && <Button onClick={handleRetrySubmit} className="w-full bg-orange-500 hover:bg-orange-600">Reintentar</Button>}<Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">Cerrar</Button></DialogFooter></DialogContent></Dialog> )}
            {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
            {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={logoForPrint} />)}
      </div>
    );
}
