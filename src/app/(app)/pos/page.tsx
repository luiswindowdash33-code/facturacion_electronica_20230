'use client';

import { ArrowLeft, Search, XCircle, ShoppingCart, FileText, Receipt, FileMinus, Plus, CheckCircle, Loader2, AlertTriangle, PackageSearch, Store, Trash2, Archive, MessageSquareWarning, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from "@/components/ui/input";
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn, numberToWords } from '@/lib/utils';
import Image from 'next/image';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from '@/components/ui/pagination';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ClientForm } from '@/components/clients/client-form';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { InvoiceItem } from '@/components/invoices/invoice-items-table';
import { getProducts } from '@/app/app/products/queries';
import { getCorrelative, emitInvoiceDirectly, getSunatConfig, getInvoiceDetails } from '@/app/app/invoices/actions';
import { createClient as createClientAction, queryRucDni, updateClient, getNextClientCode, findClientByDoc } from '@/app/app/clients/actions';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Product } from '@/app/app/products/page';
import type { Client } from '@/app/app/clients/page';
import { useToast } from '@/hooks/use-toast';
import { formatInTimeZone } from 'date-fns-tz';
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { CreditNoteItem } from "@/components/invoices/credit-note-items-table";
import { ScrollArea } from '@/components/ui/scroll-area';
import detraccionesData from '@/lib/detracciones.json';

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

const paymentMethods = [
  { id: 'Efectivo', label: 'Efectivo' },
  { id: 'Tarjeta', label: 'Tarjeta' },
  { id: 'Yape', label: 'Yape' },
  { id: 'Plin', label: 'Plin' },
];

export default function POSPage() {
  const { toast } = useToast();
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;
  const [docType, setDocType] = useState<'boleta' | 'factura' | 'nota-credito'>('boleta');
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isGenericClient, setIsGenericClient] = useState(false);
  const [payments, setPayments] = useState([{ id: Date.now(), method: 'Efectivo', amount: '' }]);
  const [cartItems, setCartItems] = useState<InvoiceItem[]>([]);
  const [clientForModal, setClientForModal] = useState<Partial<Client> | null>(null);
  const [currentClient, setCurrentClient] = useState<Partial<Client> & { ubigeo?: string | null }>({ num_doc: '', name: '', address: '', ubigeo: '', });
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [fullSerieString, setFullSerieString] = useState('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(true);
  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null } | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>('idle');
  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string, errorDetails?: any} | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [allBranches, setAllBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [logoForPrint, setLogoForPrint] = useState<string | null>(null);
  const [sunatConfig, setSunatConfig] = useState<any>(null);

  // NC State
  const [ncAffectedDocType, setNcAffectedDocType] = useState<'factura' | 'boleta'>('factura');
  const [ncMotive, setNcMotive] = useState<string>('');
  const [ncReimbursementMethod, setNcReimbursementMethod] = useState<string>('');
  const [ncSearchValues, setNcSearchValues] = useState({ serie: '', correlativo: '' });
  const [isSearchingNc, setIsSearchingNc] = useState(false);
  const [ncAffectedInvoice, setNcAffectedInvoice] = useState<{header: any, items: CreditNoteItem[] } | null>(null);
  const [creditNoteItems, setCreditNoteItems] = useState<CreditNoteItem[]>([]);
  const [ncFullSerie, setNcFullSerie] = useState('');
  const [ncCorrelative, setNcCorrelative] = useState<number | null>(null);
  const [isLoadingNcCorrelative, setIsLoadingNcCorrelative] = useState(false);

  const { total } = useMemo(() => {
    if (!cartItems || cartItems.length === 0) return { total: 0 };
    let gravadas = 0, exoneradas = 0, inafectas = 0;
    for (const item of cartItems) {
        const lineValue = item.quantity * item.unitPrice;
        if (item.igv_type.includes('Gravado')) gravadas += lineValue;
        else if (item.igv_type.includes('Exonerado')) exoneradas += lineValue;
        else inafectas += lineValue;
    }
    const currentTotal = Math.round((gravadas * 1.18 + exoneradas + inafectas) * 100) / 100;
    return { total: currentTotal };
  }, [cartItems]);

  const detractionInfo = useMemo(() => {
    if (docType !== 'factura' || !sunatConfig?.detraccion_codigo || !sunatConfig?.bancos_json?.BN) return null;
    const activity = detraccionesData.find(d => d.code === sunatConfig.detraccion_codigo);
    if (!activity || total <= activity.minAmount) return null;
    
    const amount = Math.round(total * (activity.percentage / 100));
    return { ...activity, amount };
  }, [total, docType, sunatConfig]);
  
    const { ncTotal } = useMemo(() => {
        if (creditNoteItems.length === 0) return { ncTotal: 0 };
        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0);
        const gravadas = itemsToSubmit.reduce((acc, item) => acc + (item.cantidad * item.valor_unitario), 0);
        return { ncTotal: Math.round((gravadas * 1.18) * 100) / 100 };
    }, [creditNoteItems]);

  const areClientDetailsComplete = useMemo(() => {
    if (isGenericClient) return true;
    const hasBaseInfo = !!currentClient.num_doc && !!currentClient.name;
    const requiresAddressAndUbigeo = docType === 'factura' || (docType === 'boleta' && total > 700);
    return requiresAddressAndUbigeo ? (hasBaseInfo && !!currentClient.address && !!currentClient.ubigeo) : hasBaseInfo;
  }, [currentClient, isGenericClient, docType, total]);

  const fetchCorrelative = useCallback(async (branchId: string, forDocType: 'factura' | 'boleta') => {
    if (!branchId) return;
    setIsLoadingCorrelative(true); setCorrelative(null); setFullSerieString('');
    
    let branches = allBranches;
    if (branches.length === 0) {
        const { data } = await supabaseClient.from('empresas').select('*');
        if (data) branches = data;
    }

    const branch = branches.find(b => b.id.toString() === branchId);
    if (!branch?.serie_prefijo) { setIsLoadingCorrelative(false); return; }
    
    const prefixForSearch = (forDocType === 'factura' ? 'F' : 'B') + branch.serie_prefijo;

    try {
        const result = await getCorrelative(forDocType === 'factura' ? '01' : '03', prefixForSearch, branchId);
        if (result.error) throw new Error(result.error);
        
        let curS = 1; let nCorr = 1;
        if (result.data) {
            curS = result.data.serie;
            nCorr = result.data.correlativo_actual + 1;
        }
        
        setFullSerieString(`${prefixForSearch}${String(curS).padStart(2, '0')}`);
        setCorrelative(nCorr);
        
    } catch (e: any) { toast({ variant: 'destructive', title: 'Error Correlativo', description: e.message }); }
    finally { setIsLoadingCorrelative(false); }
  }, [toast, allBranches]);

  const fetchNCCorrelative = useCallback(async (branchId: string, forAffectedDocType: 'factura' | 'boleta') => {
      if (!branchId) return;
      setIsLoadingNcCorrelative(true); setNcCorrelative(null); setNcFullSerie('');
      
      let branches = allBranches;
      if (branches.length === 0) {
          const { data } = await supabaseClient.from('empresas').select('*');
          if (data) branches = data;
      }

      const branch = branches.find(b => b.id.toString() === branchId);
      if (!branch?.serie_prefijo) { setIsLoadingNcCorrelative(false); return; }
      
      const prefixForSearch = (forAffectedDocType === 'factura' ? 'FF' : 'BB') + branch.serie_prefijo;

      try {
          const result = await getCorrelative('07', prefixForSearch, branchId);
          if (result.error) throw new Error(result.error);
          
          let curS = 1; let nCorr = 1;
          if (result.data) {
            curS = result.data.serie;
            nCorr = result.data.correlativo_actual + 1;
          }
          
          setNcFullSerie(`${prefixForSearch}${String(curS).padStart(2, '0')}`);
          setNcCorrelative(nCorr);

      } catch (e: any) { toast({ variant: 'destructive', title: 'Error Correlativo NC', description: e.message }); }
      finally { setIsLoadingNcCorrelative(false); }
  }, [toast, allBranches]);

   useEffect(() => {
    async function loadInitialData() {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            try {
                const user = JSON.parse(storedUser); setUserData(user);
                if (user.role === 'Colaborador' && user.tienda_id) setSelectedBranchId(user.tienda_id.toString());

                const [branchesRes, configRes] = await Promise.all([
                    supabaseClient.from('empresas').select('*'),
                    getSunatConfig()
                ]);

                if (branchesRes.error) throw new Error('No se pudieron cargar las tiendas.');
                setAllBranches(branchesRes.data || []);
                if (configRes.data) setSunatConfig(configRes.data);
                
                const productsResult = await getProducts(user.role === 'Colaborador' ? user.tienda_id : undefined);
                if(productsResult.error) throw new Error(productsResult.error);
                setAllProducts(productsResult.data || []);
            } catch (e: any) { toast({ variant: 'destructive', title: 'Error de Carga', description: e.message }); }
            finally { setLoadingProducts(false); }
        }
    };
    loadInitialData();
  }, [toast]);
  
  useEffect(() => { if (docType !== 'nota-credito' && selectedBranchId) fetchCorrelative(selectedBranchId, docType as 'factura' | 'boleta'); }, [docType, selectedBranchId, fetchCorrelative]);
  useEffect(() => { if (docType === 'nota-credito' && selectedBranchId) fetchNCCorrelative(selectedBranchId, ncAffectedDocType); }, [docType, selectedBranchId, ncAffectedDocType, fetchNCCorrelative]);
  
  const handleFullReset = useCallback(() => {
    setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
    setCartItems([]); setPayments([{ id: Date.now(), method: 'Efectivo', amount: '' }]);
    setIsGenericClient(false); setLastSubmittedInvoice(null); setProcessingStatus('idle'); setConfirmationData(null); setLogoForPrint(null);
    setNcAffectedInvoice(null); setCreditNoteItems([]); setNcSearchValues({ serie: '', correlativo: '' }); setNcMotive(''); setNcReimbursementMethod('');
    if (selectedBranchId) { if (docType === 'nota-credito') fetchNCCorrelative(selectedBranchId, ncAffectedDocType); else fetchCorrelative(selectedBranchId, docType as 'factura' | 'boleta'); }
  }, [selectedBranchId, docType, ncAffectedDocType, fetchCorrelative, fetchNCCorrelative]);

  const filteredProducts = useMemo(() => {
    const branchIdNum = selectedBranchId ? Number(selectedBranchId) : null;
    if (!branchIdNum) return [];
    let productsByBranch = allProducts.filter(p => p.tienda_id === branchIdNum);
    if (productSearchTerm) {
        productsByBranch = productsByBranch.filter(p => p.description.toLowerCase().includes(productSearchTerm.toLowerCase()) || p.code.toLowerCase().includes(productSearchTerm.toLowerCase()));
    }
    return productsByBranch;
  }, [allProducts, selectedBranchId, productSearchTerm]);

  const totalPaid = useMemo(() => payments.reduce((acc, payment) => acc + (parseFloat(payment.amount || '0') || 0), 0), [payments]);

  const paymentStatus = useMemo(() => {
    if (cartItems.length === 0) return null;
    const difference = totalPaid - total;
    if (Math.abs(difference) < 0.01 && total > 0) return { isComplete: true, text: `S/ 0.00`, label: 'Pagado', color: 'text-green-600' };
    else if (difference > 0.01) return { isComplete: true, text: `S/ ${difference.toFixed(2)}`, label: 'Vuelto', color: 'text-green-600' };
    else return { isComplete: false, text: `S/ ${(-difference).toFixed(2)}`, label: 'Faltante', color: 'text-red-600' };
  }, [total, totalPaid, cartItems]);

  const handleProductSelect = (product: Product) => {
    const salePriceWithoutTax = product.igv_type.startsWith('Gravado') ? product.price / 1.18 : product.price;
    const newItem: InvoiceItem = { id: `${product.id}_${Date.now()}`, code: product.code, description: product.description, quantity: 1, unitPrice: salePriceWithoutTax, igv_type: product.igv_type, unitCode: product.unit_cod || 'NIU' };
    const existingIndex = cartItems.findIndex(item => item.code === newItem.code);
    if (existingIndex > -1) setCartItems(prev => prev.map((item, idx) => idx === existingIndex ? { ...item, quantity: item.quantity + 1 } : item));
    else setCartItems(prev => [...prev, newItem]);
    toast({ title: "Producto Añadido", description: `"${newItem.description}"` });
  };
  
  const handleItemChange = (id: string, value: string) => {
    const newQuantity = parseInt(value, 10);
    if (!isNaN(newQuantity) && newQuantity >= 0) setCartItems(prev => prev.map(item => item.id === id ? { ...item, quantity: newQuantity } : item));
  };

  const handleItemDelete = (id: string) => setCartItems(prev => prev.filter(item => item.id !== id));
  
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
    const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
    const finalData = { ...clientData, tienda_id: branchId ? Number(branchId) : null };
    const existing = await findClientByDoc(clientData.num_doc!, branchId ? Number(branchId) : undefined);
    const result = existing.data?.id ? await updateClient(existing.data.id, finalData) : await createClientAction(finalData);
    if (result.error) toast({variant: 'destructive', title: 'Error', description: result.error});
    else { toast({title: 'Éxito', description: `Cliente guardado.`}); setIsClientModalOpen(false); const nC = await findClientByDoc(clientData.num_doc!, branchId ? Number(branchId) : undefined); if (nC.data) setCurrentClient(nC.data); }
  };

  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    if(processingStatus !== 'processing') handleFullReset();
  };

  const handleRetrySubmit = () => {
    setIsConfirmationModalOpen(false); setProcessingStatus('idle'); setLastSubmittedInvoice(null); setConfirmationData(null);
    handleSubmit(new Event('submit') as any);
  }
  
   const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (docType === 'nota-credito') { await handleCreditNoteSubmit(); return; }
    const branchId = selectedBranchId;
    if (!correlative || !fullSerieString || !branchId || !areClientDetailsComplete) { toast({ variant: "destructive", title: "Datos incompletos", description: "Verifique cliente y montos." }); return; }
    
    setIsLoading(true); setProcessingStatus('processing');
    const documentNumber = `${fullSerieString}-${String(correlative).padStart(8, '0')}`;
    setConfirmationData({ documentType: docType === 'factura' ? 'Factura' : 'Boleta', documentNumber });
    setIsConfirmationModalOpen(true);
    
    const companyData = allBranches.find(b => b.id.toString() === branchId);
    const formattedDate = formatInTimeZone(new Date(), 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX");
    
    const rawPayments = payments.map(p => ({ monto: parseFloat(p.amount || '0'), metodo_pago: p.method })).filter(p => p.monto > 0);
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
    
    const rawData: any = {
      tipoOperacion: detractionInfo ? "1001" : "0101",
      tipoDoc: docType === 'factura' ? '01' : '03', serie: fullSerieString.substring(0, 4), correlativo: String(correlative).padStart(8, '0'), fechaEmision: formattedDate,
      legends: [{ code: "1000", value: numberToWords(total) }],
      client: { tipoDoc: isGenericClient ? '0' : (currentClient.num_doc?.length === 11 ? '6' : '1'), numDoc: currentClient.num_doc, rznSocial: currentClient.name, address: { direccion: currentClient.address || '-', ubigeo: currentClient.ubigeo } },
      company: { ruc: sunatConfig.ruc, razonSocial: sunatConfig.razon_social, nombreComercial: companyData.name, address: { direccion: companyData.direccion, ubigeo: companyData.razon_social } },
      details: cartItems.map(item => ({ codProducto: item.code, unidad: item.unitCode || 'NIU', descripcion: item.description, cantidad: item.quantity, mtoValorUnitario: item.unitPrice, tipAfeIgv: item.igv_type.startsWith('Gravado') ? "10" : (item.igv_type.startsWith('Exonerado') ? "20" : "30") })),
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
        const result = await emitInvoiceDirectly(rawData, Number(branchId));
        if (result.error) { 
            setProcessingStatus('error'); 
            setConfirmationData(prev => ({ ...prev!, errorDetails: { mensaje_sunat: result.error } })); 
        }
        else if (result.data?.sunat_success) { 
            setProcessingStatus('success'); 
            setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: null }); 
            if (sunatConfig.logo_base64) setLogoForPrint(sunatConfig.logo_base64); 
            fetchCorrelative(branchId, docType as 'factura' | 'boleta'); 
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

    const handleSearchNCInvoice = async () => {
        if (!ncSearchValues.serie || !ncSearchValues.correlativo) { toast({ variant: 'destructive', title: 'Error', description: 'Ingrese serie y correlativo.' }); return; }
        setIsSearchingNc(true); setNcAffectedInvoice(null); setCreditNoteItems([]);
        const serieCorrelativo = `${ncSearchValues.serie.toUpperCase()}-${ncSearchValues.correlativo}`;
        try {
            const invoiceResult = await getInvoiceDetails(serieCorrelativo);
            if (invoiceResult.error) { toast({ variant: 'destructive', title: 'Error', description: invoiceResult.error }); return; }
            if(invoiceResult.data){
                 const { header, items, creditNoteItems: existingCNItems } = invoiceResult.data;
                 const returnedQuantities: { [key: string]: number } = {};
                 existingCNItems.forEach(cnItem => { const code = cnItem.codigo_producto; returnedQuantities[code] = (returnedQuantities[code] || 0) + Math.abs(cnItem.cantidad); });
                 const originalItems = items.map(item => { const oQ = item.cantidad || 0; const rQ = returnedQuantities[item.codigo_producto] || 0; return { ...item, id: `orig-${item.codigo_producto}`, isCreditNoteItem: false, cantidad: oQ, availableQuantity: oQ - rQ, originalQuantity: oQ, igv_type: 'Gravado - Operación Onerosa', valor_unitario: item.valor_unitario } });
                 const combined = [...originalItems, ...existingCNItems.map(cnI => ({ ...cnI, id: `cn-${cnI.serie_correlativo_factura}-${cnI.codigo_producto}`, isCreditNoteItem: true, creditNoteOrigin: cnI.serie_correlativo_factura, cantidad: -Math.abs(cnI.cantidad), valor_unitario: Math.abs(cnI.valor_unitario), total_linea: -Math.abs(cnI.total_linea), motive: cnI.motive || 'Devuelto', igv_type: 'Gravado - Operación Onerosa' }))];
                 setNcAffectedInvoice({ header, items: combined }); setCreditNoteItems(combined); toast({ title: 'Encontrado', description: 'Comprobante cargado.' });
            }
        } catch (error: any) { toast({ variant: 'destructive', title: 'Error', description: error.message }); }
        finally { setIsSearchingNc(false); }
    };

    const handleCreditNoteItemChange = (itemId: string, newQuantity: number) => {
        setCreditNoteItems(prev => prev.map(item => (item.id === itemId && !item.isCreditNoteItem) ? { ...item, cantidad: Math.max(0, Math.min(newQuantity, item.availableQuantity ?? 0)) } : item));
    };

    const handleCreditNoteSubmit = async () => {
        const branchId = selectedBranchId;
        if (!ncAffectedInvoice || !ncMotive || !branchId || !ncCorrelative) { toast({ variant: "destructive", title: "Incompleto", description: "Faltan datos de la nota." }); return; }
        setIsLoading(true); setProcessingStatus('processing');
        const documentNumber = `${ncFullSerie}-${String(ncCorrelative).padStart(8, '0')}`;
        setConfirmationData({ documentNumber, documentType: 'Nota de Crédito' }); setIsConfirmationModalOpen(true);
        const companyData = allBranches.find(b => b.id.toString() === branchId);
        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0);
        
        const rawData = {
          tipoOperacion: "0101",
          tipoDoc: "07", serie: ncFullSerie.substring(0, 4), correlativo: String(ncCorrelative).padStart(8, '0'), fechaEmision: new Date().toISOString(),
          tipDocAfectado: ncAffectedInvoice.header.tipo_comprobante, numDocfectado: ncAffectedInvoice.header.serie_correlativo,
          codMotivo: ncMotive, desMotivo: creditNoteMotives[ncMotive],
          legends: [{ code: "1000", value: numberToWords(ncTotal) }],
          client: { tipoDoc: ncAffectedInvoice.header.Ruc === '-' ? '0' : (ncAffectedInvoice.header.Ruc.length === 11 ? '6' : '1'), numDoc: ncAffectedInvoice.header.Ruc, rznSocial: ncAffectedInvoice.header.cliente_nombre, address: { direccion: '-', ubigeo: ncAffectedInvoice.header.Ruc === '-' ? companyData.razon_social : ncAffectedInvoice.header.cliente_ubigeo } },
          company: { ruc: sunatConfig.ruc, razonSocial: sunatConfig.razon_social, nombreComercial: companyData.name, address: { direccion: companyData.direccion, ubigeo: companyData.razon_social } },
          details: itemsToSubmit.map(item => ({ codProducto: item.codigo_producto, descripcion: item.descripcion_producto, cantidad: item.cantidad, mtoValorUnitario: item.valor_unitario, tipAfeIgv: "10" })),
          payments: [{ monto: ncTotal, metodo_pago: ncMotive === '01' ? 'Anulacion' : ncReimbursementMethod }],
          config: { certificado: sunatConfig.certificate_pem, usuario_sol: sunatConfig.sol_user, clave_sol: sunatConfig.sol_pass, entorno: sunatConfig.environment }
        };

        try {
            const result = await emitInvoiceDirectly(rawData, Number(branchId));
            if (result.error) { 
                setProcessingStatus('error'); 
                setConfirmationData(prev => ({ ...prev!, errorDetails: { mensaje_sunat: result.error } })); 
            }
            else if (result.data?.sunat_success) { 
                setProcessingStatus('success'); 
                setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: null }); 
                if (sunatConfig.logo_base64) setLogoForPrint(sunatConfig.logo_base64); 
                fetchNCCorrelative(branchId, ncAffectedDocType); 
            }
            else { 
                setProcessingStatus('error'); 
                setConfirmationData(prev => ({ ...prev!, errorDetails: result.data })); 
            }
        } catch (e: any) { setProcessingStatus('error'); toast({ variant: "destructive", title: "Error", description: e.message }); }
        finally { setIsLoading(false); }
    };
    
    useEffect(() => {
        if (ncMotive === '01') { 
            setNcReimbursementMethod('Anulacion');
            if (ncAffectedInvoice) setCreditNoteItems(prev => prev.map(i => i.isCreditNoteItem ? i : {...i, cantidad: i.originalQuantity || 0}));
        } else if (ncMotive && ncReimbursementMethod === 'Anulacion') setNcReimbursementMethod('');
    }, [ncMotive, ncReimbursementMethod, ncAffectedInvoice]);
    
    const isEmissionButtonDisabled = isLoading || processingStatus !== 'idle' || (docType === 'nota-credito' 
        ? (!ncAffectedInvoice || !ncMotive || (ncMotive !== '01' && !ncReimbursementMethod) || ncTotal <= 0) 
        : (cartItems.length === 0 || !paymentStatus?.isComplete || !areClientDetailsComplete)
    );

  const renderErrorDetails = () => {
    const details = confirmationData?.errorDetails;
    if (!details) return <p className="text-muted-foreground">Sin detalles adicionales.</p>;
    const { estado_sunat, mensaje_sunat, analisis_detallado } = details;
    return (
        <div className="space-y-3 rounded-md border bg-red-50/50 p-4 text-left text-sm">
             {estado_sunat && <p className="text-center font-bold text-destructive text-base uppercase">{estado_sunat}</p>}
            {mensaje_sunat && (
                 <div className="flex items-start gap-3"><MessageSquareWarning className="h-5 w-5 flex-shrink-0 text-red-500" /><div><p className="font-bold text-red-800">Mensaje SUNAT:</p><p className="text-red-700">{mensaje_sunat}</p></div></div>
            )}
            {analisis_detallado?.solucion_automatica && (
                <div className="flex items-start gap-3"><ShieldCheck className="h-5 w-5 flex-shrink-0 text-green-600" /><div><p className="font-bold text-green-800">Posible Solución:</p><p className="text-green-700">{analisis_detallado.solucion_automatica}</p></div></div>
            )}
        </div>
    );
  };

  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleOpenPrint = async (type: 'a4' | 'ticket') => {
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
        
        setLastSubmittedInvoice({ 
            serie_correlativo: lastSubmittedInvoice.serie_correlativo, 
            xml_request_base64: dbInvoice.xml_request_base64 
        });

        if (type === 'a4') setIsInvoiceModalOpen(true);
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

  const currentDisplayNumber = useMemo(() => {
    if (isLoadingCorrelative || isLoadingNcCorrelative) return 'Cargando...';
    if (docType === 'nota-credito') {
        return ncFullSerie ? `${ncFullSerie}-${String(ncCorrelative).padStart(8, '0')}` : '—';
    }
    return fullSerieString ? `${fullSerieString}-${String(correlative).padStart(8, '0')}` : 'Seleccione tienda';
  }, [isLoadingCorrelative, isLoadingNcCorrelative, docType, ncFullSerie, ncCorrelative, fullSerieString, correlative]);

  return (
    <>
    <div className="grid grid-cols-1 lg:grid-cols-5 h-screen bg-slate-100 dark:bg-slate-900 text-foreground">
       <div className="lg:col-span-2 flex flex-col p-2 md:p-3 gap-2 h-screen">
          <div className="p-1 flex-shrink-0">
            <header className="flex items-center justify-between gap-2">
                <Button variant="outline" asChild size="sm"><Link href="/app/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Volver</Link></Button>
                {userData?.role === 'Administrador' && (
                    <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                        <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Tienda..." /></SelectTrigger>
                        <SelectContent>{allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}</SelectContent>
                    </Select>
                )}
            </header>
          </div>
          <div className="flex-shrink-0 flex flex-col sm:flex-row flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 border border-muted rounded-md p-0.5">
                  <Button variant={docType === 'boleta' ? 'default' : 'ghost'} onClick={() => setDocType('boleta')} className="h-7 px-2 text-xs"><Receipt className="mr-1 h-3 w-3"/> Boleta</Button>
                  <Button variant={docType === 'factura' ? 'default' : 'ghost'} onClick={() => setDocType('factura')} className="h-7 px-2 text-xs"><FileText className="mr-1 h-3 w-3"/> Factura</Button>
                  <Button variant={docType === 'nota-credito' ? 'default' : 'ghost'} onClick={() => setDocType('nota-credito')} className="h-7 px-2 text-xs"><FileMinus className="mr-1 h-3 w-3"/> N. Crédito</Button>
              </div>
              <Input value={currentDisplayNumber} readOnly className="text-center font-bold text-sm h-8 bg-muted/80 flex-1 min-w-[150px]" />
          </div>
          {docType === 'nota-credito' ? (
               <div className="flex-1 flex flex-col min-h-0 space-y-4">
                    <Card><CardHeader className="p-4 pb-2"><Label>Documento a Modificar</Label></CardHeader>
                        <CardContent className="p-4 pt-0"><div className="flex flex-wrap gap-2 items-end">
                                <div className="space-y-1 flex-shrink-0"><Label className="text-xs">Tipo Doc.</Label><Select value={ncAffectedDocType} onValueChange={(v) => setNcAffectedDocType(v as 'factura' | 'boleta')}><SelectTrigger className="h-9 w-[110px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="factura">Factura</SelectItem><SelectItem value="boleta">Boleta</SelectItem></SelectContent></Select></div>
                                <div className='space-y-1 flex-1 min-w-[80px]'><Label className="text-xs">Serie</Label><Input className="h-9 w-full" placeholder="F001" value={ncSearchValues.serie} onChange={(e) => setNcSearchValues(p => ({...p, serie: e.target.value}))}/></div>
                                <div className='space-y-1 flex-1 min-w-[100px]'><Label className="text-xs">Correlativo</Label><Input className="h-9 w-full" placeholder="Correlativo" value={ncSearchValues.correlativo} onChange={(e) => setNcSearchValues(p => ({...p, correlativo: e.target.value}))}/></div>
                                <Button size="icon" onClick={handleSearchNCInvoice} disabled={isSearchingNc} className="flex-shrink-0 h-9 w-9">{isSearchingNc ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4"/>}</Button>
                                <div className="space-y-1 flex-1 min-w-[150px]"><Label className="text-xs">Motivo</Label><Select value={ncMotive} onValueChange={setNcMotive} required><SelectTrigger className="h-9"><SelectValue placeholder="Motivo"/></SelectTrigger><SelectContent>{Object.entries(creditNoteMotives).map(([code, desc]) => <SelectItem key={code} value={code}>{desc}</SelectItem>)}</SelectContent></Select></div>
                            </div></CardContent></Card>
                   <div className="flex-1 border rounded-md min-h-0 flex flex-col"><div className="flex-shrink-0"><Table><TableHeader className="sticky top-0 bg-muted z-10"><TableRow><TableHead className="p-1 text-xs w-[70px]">Cant.</TableHead><TableHead className="p-1 text-xs">Producto</TableHead><TableHead className="p-1 text-xs text-right w-[85px]">Total S/</TableHead><TableHead className="p-1 text-xs text-center w-[40px]">-</TableHead></TableRow></TableHeader></Table></div>
                      <ScrollArea className="flex-1">{ncAffectedInvoice ? (<Table><TableBody>{creditNoteItems.map(item => (
                                        <TableRow key={item.id} className={cn(item.isCreditNoteItem && "bg-red-50 hover:bg-red-100/60")}>
                                            <TableCell className="p-1 w-[70px]"><Input type="number" value={item.cantidad || ''} onChange={(e) => handleCreditNoteItemChange(item.id, parseInt(e.target.value, 10))} className="h-8 w-16 text-center" readOnly={item.isCreditNoteItem} disabled={item.availableQuantity === 0}/></TableCell>
                                            <TableCell className="p-1 text-xs"><p>{item.descripcion_producto}</p>{item.isCreditNoteItem && <span className="text-red-700">({item.motive})</span>}{item.availableQuantity === 0 && !item.isCreditNoteItem && <Badge variant="destructive">DEVUELTO</Badge>}</TableCell>
                                            <TableCell className={cn("p-1 text-right w-[85px] font-semibold", item.isCreditNoteItem && "text-red-600")}>{item.isCreditNoteItem && '-'}S/ {(item.valor_unitario * 1.18 * Math.abs(item.cantidad)).toFixed(2)}</TableCell>
                                            <TableCell className="p-1 text-center w-[40px]"><Button size="icon" variant="ghost" onClick={() => setCreditNoteItems(prev => prev.filter(i => i.id !== item.id))} className="h-8 w-8" disabled={item.isCreditNoteItem}><Trash2 className="h-4 w-4 text-destructive"/></Button></TableCell>
                                        </TableRow>))}</TableBody></Table>) : (<div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-muted-foreground h-full"><Archive className="h-12 w-12 mb-4"/><p className="font-semibold">Busque un comprobante</p></div>)}
                      </ScrollArea></div>
                  <div className="space-y-2 flex-shrink-0"><Label>Reembolso</Label><Select value={ncReimbursementMethod} onValueChange={setNcReimbursementMethod} required disabled={ncMotive === '01'}><SelectTrigger><SelectValue placeholder={ncMotive === '01' ? 'Anulación' : "Reembolso..."}/></SelectTrigger><SelectContent>{Object.entries(reimbursementMethods).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>
              </div>
          ) : (
            <>
              <div className="flex-shrink-0 space-y-1">
                <div className="flex items-center justify-between"><Label className="text-xs">Cliente</Label></div>
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <Input placeholder="DNI/RUC" className="w-28 flex-shrink-0 h-9" value={currentClient.num_doc || ''} onChange={(e) => setCurrentClient(p => ({...p, num_doc: e.target.value}))} disabled={isGenericClient} />
                  <Input placeholder="Nombre" value={currentClient.name || ''} readOnly className="bg-muted/50 flex-grow h-9" />
                  <Button variant="outline" size="icon" onClick={handleOpenClientModal} disabled={isSearchingClient || isGenericClient} className="h-9 w-9 flex-shrink-0">{isSearchingClient ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}</Button>
                  <div className="flex items-center space-x-1 pl-1"><Switch id="generic-client-switch" checked={isGenericClient} onCheckedChange={setIsGenericClient} /><Label htmlFor="generic-client-switch" className="text-xs">Varios</Label></div>
                </div>
              </div>
              
              {detractionInfo && (
                <div className="bg-amber-50 border border-amber-200 p-2 rounded-md flex items-start gap-2 animate-in fade-in zoom-in duration-300">
                    <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5" />
                    <div className="text-[10px] leading-tight text-amber-800">
                        <p className="font-bold">FACTURA SUJETA A DETRACCIÓN ({detractionInfo.percentage}%)</p>
                        <p>Monto: S/ {detractionInfo.amount.toFixed(2)} | Actividad: {detractionInfo.code}</p>
                    </div>
                </div>
              )}

              <div className="flex-1 border rounded-md min-h-0 flex flex-col"><div className="flex-shrink-0"><Table><TableHeader className="sticky top-0 bg-muted z-10"><TableRow><TableHead className="p-1 w-[70px]">Cant.</TableHead><TableHead className="p-1">Producto</TableHead><TableHead className="p-1 text-right w-[85px]">Total S/</TableHead><TableHead className="p-1 text-center w-[40px]">-</TableHead></TableRow></TableHeader></Table></div>
                <div className="overflow-y-auto flex-1"><Table><TableBody>{cartItems.length > 0 ? cartItems.map(item => (
                                <TableRow key={item.id}><TableCell className="p-1 w-[70px]"><Input type="number" value={item.quantity === 0 ? '' : item.quantity} onChange={(e) => handleItemChange(item.id, e.target.value)} className="h-8 w-16 text-center" /></TableCell><TableCell className="p-1"><p className="font-semibold text-sm leading-tight">{item.description}</p><p className="text-xs text-muted-foreground">S/ {(item.unitPrice * 1.18).toFixed(2)}</p></TableCell><TableCell className="p-1 font-bold text-right w-[85px]">{ (item.quantity * item.unitPrice * 1.18).toFixed(2)}</TableCell><TableCell className="p-1 text-center w-[40px]"><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleItemDelete(item.id)}><XCircle className="h-4 w-4"/></Button></TableCell></TableRow>
                            )) : (<TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground"><div className="flex flex-col items-center justify-center gap-2"><ShoppingCart className="h-8 w-8" /><span>Carrito vacío</span></div></TableCell></TableRow>)}</TableBody></Table></div></div>
              <div className="border-t mt-auto pt-2 space-y-2 flex-shrink-0"><Label className="font-semibold text-xs">Pago</Label>{payments.map((p, i) => (<div key={p.id} className="flex gap-2 items-center"><Select value={p.method} onValueChange={(v) => setPayments(prev => prev.map(pay => pay.id === p.id ? { ...pay, method: v } : pay))}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{paymentMethods.map(pm => <SelectItem key={pm.id} value={pm.id}>{pm.label}</SelectItem>)}</SelectContent></Select><Input type="number" placeholder="Monto" value={p.amount} onChange={(e) => setPayments(prev => prev.map(pay => pay.id === p.id ? { ...pay, amount: e.target.value } : pay))} className="w-full h-9"/>{payments.length > 1 ? (<Button variant="ghost" size="icon" onClick={() => setPayments(prev => prev.filter(pay => pay.id !== p.id))} className="h-9 w-9"><XCircle className="h-4 w-4 text-destructive" /></Button>) : (<Button variant="outline" size="icon" onClick={() => setPayments([...payments, { id: Date.now(), method: 'Tarjeta', amount: '' }])} className="h-9 w-9 flex-shrink-0"><Plus className="h-4 w-4" /></Button>)}</div>))}</div>
            </>)}
          <div className="border-t pt-1 space-y-1 flex-shrink-0">{docType === 'nota-credito' ? (<><div className="flex justify-between font-bold text-2xl text-primary"><span>TOTAL</span><span>S/ {ncTotal.toFixed(2)}</span></div></>) : (<><div className="flex justify-between font-bold text-2xl text-primary"><span>TOTAL</span><span>S/ {total.toFixed(2)}</span></div>{cartItems.length > 0 && paymentStatus && <div className={cn("flex justify-between font-bold p-1 rounded-md text-lg", paymentStatus.color)}><span className="capitalize">{paymentStatus.label}</span><span className="font-mono">{paymentStatus.text}</span></div>}</>)}<Button className="w-full h-12 text-base" size="lg" disabled={isEmissionButtonDisabled} onClick={handleSubmit}>{isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Procesando...</> : `Procesar ${docType === 'nota-credito' ? 'N.C.' : 'Venta'}`}</Button></div>
      </div>
      <div className={cn("lg:col-span-3 p-2 md:p-4 flex flex-col h-screen", docType === 'nota-credito' && "opacity-20 pointer-events-none")}>
        <Card className="h-full flex-1 flex flex-col shadow-lg"><CardHeader className="p-2 md:p-4 flex-shrink-0"><Input placeholder="Buscar producto..." className="w-full" value={productSearchTerm} onChange={(e) => setProductSearchTerm(e.target.value)}/></CardHeader>
            <CardContent className="p-2 md:p-4 flex-1 flex flex-col min-h-0"><div className="flex-1 overflow-y-auto">{loadingProducts ? (<div className="flex items-center justify-center h-full"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>) : !selectedBranchId ? (<div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8"><Store className="h-12 w-12 mb-4" /><p className="font-semibold">Seleccione tienda</p></div>) : filteredProducts.length === 0 ? (<div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8"><PackageSearch className="h-12 w-12 mb-4" /><p className="font-semibold">No se encontraron productos</p></div>) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">{paginatedProducts.map(product => (<Card key={product.id} className="overflow-hidden group cursor-pointer hover:border-primary transition-colors flex flex-col" onClick={() => handleProductSelect(product)}><div className="relative w-full aspect-square bg-muted">{product.url_imagen ? (<Image src={product.url_imagen} alt={product.description} fill={true} style={{objectFit: "cover"}} />) : (<div className="w-full h-full flex items-center justify-center bg-muted"><PackageSearch className="w-1/2 h-1/2 text-muted-foreground" /></div>)}</div><div className="p-2 flex-grow flex flex-col"><p className="font-bold text-xs truncate group-hover:text-primary flex-grow">{product.description}</p><div className="flex items-center justify-between mt-1"><Badge variant={product.stock && product.stock > 10 ? 'default' : 'destructive'} className={cn("text-xs px-1.5 py-0.5", product.stock && product.stock > 10 && "bg-green-600 border-transparent text-white")}>{product.stock}</Badge><p className="font-extrabold text-sm">S/{product.price.toFixed(2)}</p></div></div></Card>))}</div>)}</div>
              {totalPages > 1 && (<div className="flex items-center justify-center pt-4 border-t mt-4 flex-shrink-0"><Pagination><PaginationContent><PaginationItem><PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }}/></PaginationItem><PaginationItem><span className="font-semibold text-sm">Página {currentPage} de {totalPages}</span></PaginationItem><PaginationItem><PaginationNext href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }}/></PaginationItem></PaginationContent></Pagination></div>)}
            </CardContent></Card>
      </div>
    </div>
    <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}><DialogContent className="sm:max-w-[650px]" onInteractOutside={(e) => e.preventDefault()}><DialogHeader><DialogTitle>Cliente</DialogTitle></DialogHeader><ClientForm onSave={handleSaveClient} onCancel={() => setIsClientModalOpen(false)} client={clientForModal} /></DialogContent></Dialog>
    {confirmationData && (<Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); }}><DialogContent className="sm:max-w-md" onInteractOutside={(e) => { if (processingStatus === 'processing') e.preventDefault(); }}><DialogHeader className="items-center text-center"><div className={cn("rounded-full p-3", processingStatus === 'success' ? 'bg-green-100' : 'bg-blue-100' )}>{processingStatus === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}{processingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}{processingStatus === 'error' && <AlertTriangle className="h-8 w-8 text-red-500" />}</div><DialogTitle className="text-xl">{processingStatus === 'processing' ? 'Procesando...' : (processingStatus === 'success' ? 'Comprobante Aceptado' : 'Error')}</DialogTitle></DialogHeader>
            <div className="p-4 space-y-4 text-center"><div className="text-muted-foreground">{confirmationData.documentType} N° <Badge variant="secondary" className="text-base">{confirmationData.documentNumber}</Badge></div>{processingStatus === 'error' && renderErrorDetails()}</div>
            <DialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2">{processingStatus === 'success' && (<><Button onClick={() => handleOpenPrint('a4')} className="w-full"><FileText className="mr-2 h-4 w-4" />Imprimir A4</Button><Button variant="secondary" onClick={() => handleOpenPrint('ticket')} className="w-full"><Receipt className="mr-2 h-4 w-4" />Imprimir Ticket</Button></>)}{processingStatus === 'error' && (<Button onClick={handleRetrySubmit} className="w-full bg-orange-500 hover:bg-orange-600">Reintentar Envío</Button>)}<Button variant="outline" className="w-full" onClick={handleCloseConfirmationModal}>Cerrar</Button></DialogFooter></DialogContent></Dialog>)}
      {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
      {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={logoForPrint} />)}
    </>
  );
}
