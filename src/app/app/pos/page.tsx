
'use client';

import { ArrowLeft, UserPlus, Search, XCircle, ShoppingCart, FileText, Receipt, FileMinus, Plus, CheckCircle, Loader2, AlertTriangle, PackageSearch, Store, AlertCircle as AlertCircleIcon, X, Trash2, Code, MessageSquareWarning, ShieldCheck, FileWarning, CalendarIcon, Archive } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from "@/components/ui/input";
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn, numberToWords } from '@/lib/utils';
import Image from 'next/image';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from '@/components/ui/pagination';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { ClientForm } from '@/components/clients/client-form';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { InvoiceItem } from '@/components/invoices/invoice-items-table';
import { getProducts } from '@/app/app/products/queries';
import { getCorrelative, updateCorrelative, checkForSuccess, getLatestErrorLogId, checkForNewErrorLog, getInvoiceDetails, registerCreditNotePayment } from '@/app/app/invoices/actions';
import { createClient as createClientAction, findClientByDoc, queryRucDni, updateClient, getNextClientCode } from '@/app/app/clients/actions';
import { getSunatConfig } from '@/app/app/empresas/configuracion-sunat/actions';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Product, ProductPackage } from '@/app/app/products/page';
import type { Client } from '@/app/app/clients/page';
import { useToast } from '@/hooks/use-toast';
import { format, formatInTimeZone } from 'date-fns-tz';
import { es } from "date-fns/locale";
import { TicketDialog } from '@/components/invoices/ticket-dialog';
import { InvoiceDialog } from '@/components/invoices/invoice-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { CreditNoteItem } from "@/components/invoices/credit-note-items-table";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ScrollArea } from '@/components/ui/scroll-area';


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

  const [serie, setSerie] = useState('');
  const [correlative, setCorrelative] = useState<number | null>(null);
  const [seriePrefix, setSeriePrefix] = useState('');
  const [isLoadingCorrelative, setIsLoadingCorrelative] = useState(true);
  
  const [lastSubmittedInvoice, setLastSubmittedInvoice] = useState<{ serie_correlativo: string, xml_request_base64: string | null, lastErrorId: number | null } | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>('idle');
  const [isConfirmationModalOpen, setIsConfirmationModalOpen] = useState(false);
  const [confirmationData, setConfirmationData] = useState<{documentType: string, documentNumber: string, errorDetails?: any} | null>(null);

  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  const [userData, setUserData] = useState<any>(null);
  const [allBranches, setAllBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  
  const [logoForPrint, setLogoForPrint] = useState<string | null>(null);

  // --- START: Credit Note Specific State ---
  const [ncDate, setNcDate] = useState<Date | undefined>(new Date());
  const [ncAffectedDocType, setNcAffectedDocType] = useState<'factura' | 'boleta'>('factura');
  const [ncMotive, setNcMotive] = useState<string>('');
  const [ncReimbursementMethod, setNcReimbursementMethod] = useState<string>('');

  const [ncSearchValues, setNcSearchValues] = useState({ serie: '', correlativo: '' });
  const [isSearchingNc, setIsSearchingNc] = useState(false);
  
  const [ncAffectedInvoice, setNcAffectedInvoice] = useState<{header: any, items: CreditNoteItem[] } | null>(null);
  const [creditNoteItems, setCreditNoteItems] = useState<CreditNoteItem[]>([]);

  const [ncSerie, setNcSerie] = useState('');
  const [ncCorrelative, setNcCorrelative] = useState<number | null>(null);
  const [ncSeriePrefix, setNcSeriePrefix] = useState('');
  const [isLoadingNcCorrelative, setIsLoadingNcCorrelative] = useState(false);
  // --- END: Credit Note Specific State ---
  
  const { mtoOperGravadas, mtoOperExoneradas, mtoOperInafectas, mtoIGV, total, totalInWords } = useMemo(() => {
    if (!cartItems || cartItems.length === 0) {
      return { mtoOperGravadas: 0, mtoOperExoneradas: 0, mtoOperInafectas: 0, mtoIGV: 0, total: 0, totalInWords: 'CERO CON 00/100 SOLES' };
    }
    
    let gravadas = 0, exoneradas = 0, inafectas = 0;

    for (const item of cartItems) {
        const quantity = parseFloat(String(item.quantity)) || 0;
        const unitPrice = parseFloat(String(item.unitPrice)) || 0;

        if (isNaN(quantity) || isNaN(unitPrice)) continue;

        const lineValue = quantity * unitPrice;
        const igvType = (item.igv_type || 'Gravado').toString();

        if (igvType.includes('Gravado')) {
            gravadas += lineValue;
        } else if (igvType.includes('Exonerado')) {
            exoneradas += lineValue;
        } else if (igvType.includes('Inafecto')) {
            inafectas += lineValue;
        }
    }
    
    const igv = Math.round((gravadas * 0.18) * 100) / 100;
    const currentTotal = Math.round((gravadas * 1.18 + exoneradas + inafectas) * 100) / 100;
      
    return { 
      mtoOperGravadas: gravadas, 
      mtoOperExoneradas: exoneradas, 
      mtoOperInafectas: inafectas, 
      mtoIGV: igv, 
      total: currentTotal, 
      totalInWords: numberToWords(currentTotal) 
    };
  }, [cartItems]);
  
    const { ncTotal, ncSubTotal, ncIgv, ncTotalInWords } = useMemo(() => {
        if (creditNoteItems.length === 0) return { ncTotal: 0, ncSubTotal: 0, ncIgv: 0, ncTotalInWords: 'CERO CON 00/100 SOLES' };

        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0 && (item.availableQuantity ?? 0) > 0);
        
        const currentItemsTotal = itemsToSubmit.reduce((acc, item) => {
                 const valorLinea = item.cantidad * item.valor_unitario;
                 return acc + valorLinea;
            }, 0);
        
        const gravadas = currentItemsTotal;
        const currentIgv = gravadas * 0.18;
        const currentTotal = gravadas + currentIgv;

        return {
            ncTotal: currentTotal,
            ncSubTotal: gravadas,
            ncIgv: currentIgv,
            ncTotalInWords: numberToWords(currentTotal)
        };
    }, [creditNoteItems]);

  const areClientDetailsComplete = useMemo(() => {
    if (isGenericClient) return true;
    
    const hasBaseInfo = !!currentClient.num_doc && !!currentClient.name;
    const requiresAddressAndUbigeo = docType === 'factura' || (docType === 'boleta' && total > 700);
    
    if (requiresAddressAndUbigeo) {
        return hasBaseInfo && !!currentClient.address && !!currentClient.ubigeo;
    }
    
    return hasBaseInfo;
  }, [currentClient, isGenericClient, docType, total]);

  const tipoDocCod = docType === 'factura' ? '01' : '03';
  const clientDocType = useMemo(() => {
    if (isGenericClient) return '0';
    if (currentClient.num_doc?.length === 11) return '6';
    if (currentClient.num_doc?.length === 8) return '1';
    return '1'; // Default DNI
  }, [isGenericClient, currentClient.num_doc]);

  const fetchCorrelative = useCallback(async (branchId: string, forDocType: 'factura' | 'boleta') => {
    if (!branchId || allBranches.length === 0) return;

    setIsLoadingCorrelative(true);
    setCorrelative(null); setSerie(''); setSeriePrefix('');

    const branch = allBranches.find(b => b.id.toString() === branchId);
    if (!branch?.serie_prefijo) {
      if(allBranches.length > 0) toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La tienda seleccionada no tiene un prefijo de serie configurado.' });
      setIsLoadingCorrelative(false);
      return;
    }
    
    const baseDocPrefix = forDocType === 'factura' ? 'F' : 'B';
    const finalSeriePrefix = `${baseDocPrefix}${branch.serie_prefijo}`;
    const docCode = forDocType === 'factura' ? '01' : '03';

    try {
        const result = await getCorrelative(docCode, finalSeriePrefix, branchId);
        if (result.error) throw new Error(result.error);
        
        let currentSerieNum = 1; let nextCorr = 1;
        if (result.data) {
            currentSerieNum = result.data.serie;
            nextCorr = result.data.correlativo_actual + 1;
        }
        
        setSeriePrefix(finalSeriePrefix);
        setSerie(String(currentSerieNum).padStart(2, '0'));
        setCorrelative(nextCorr);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error de Conexión', description: `No se pudo obtener el correlativo para la serie ${finalSeriePrefix}: ${error.message}` });
    } finally {
      setIsLoadingCorrelative(false);
    }
  }, [toast, allBranches]);

  const fetchNCCorrelative = useCallback(async (branchId: string, forAffectedDocType: 'factura' | 'boleta') => {
      if (!branchId || allBranches.length === 0) return;
      
      setIsLoadingNcCorrelative(true);
      setNcCorrelative(null); setNcSerie(''); setNcSeriePrefix('');

      const branch = allBranches.find(b => b.id.toString() === branchId);
      if (!branch?.serie_prefijo) {
        if (allBranches.length > 0) toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La tienda seleccionada no tiene un prefijo de serie configurado.' });
        setIsLoadingNcCorrelative(false);
        return;
      }
      
      const baseDocPrefix = forAffectedDocType === 'factura' ? 'FF' : 'BB';
      const finalSeriePrefix = `${baseDocPrefix}${branch.serie_prefijo}`;

      try {
          const result = await getCorrelative('07', finalSeriePrefix, branchId);
          if (result.error) throw new Error(result.error);
          
          let currentSerieNum = 1; let nextCorr = 1;
          if (result.data) {
              currentSerieNum = result.data.serie;
              nextCorr = result.data.correlativo_actual + 1;
          }
          
          setNcSeriePrefix(finalSeriePrefix);
          setNcSerie(String(currentSerieNum));
          setNcCorrelative(nextCorr);
      } catch (error: any) {
          toast({ variant: 'destructive', title: 'Error de Conexión', description: `No se pudo obtener el correlativo para la serie ${finalSeriePrefix}: ${error.message}` });
      } finally {
        setIsLoadingNcCorrelative(false);
      }
  }, [toast, allBranches]);

   useEffect(() => {
    async function loadInitialData() {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            try {
                const user = JSON.parse(storedUser);
                setUserData(user);

                const { data: branchesData, error } = await supabaseClient.from('empresas').select('*');
                if (error) throw new Error('No se pudieron cargar las tiendas.');
                const branchesWithUbigeo = (branchesData || []).map(b => ({...b, ubigeo: b.razon_social || null}));
                setAllBranches(branchesWithUbigeo);

                let tiendaIdToFetch = undefined;
                if (user.role === 'Colaborador' && user.tienda_id) {
                    setSelectedBranchId(user.tienda_id.toString());
                    tiendaIdToFetch = user.tienda_id;
                }
                
                const productsResult = await getProducts(tiendaIdToFetch);
                if(productsResult.error) throw new Error(productsResult.error);
                setAllProducts(productsResult.data || []);

            } catch (e: any) {
                toast({ variant: 'destructive', title: 'Error de Carga', description: e.message });
            } finally {
                setLoadingProducts(false);
            }
        } else {
            toast({ variant: 'destructive', title: 'Error de Sesión', description: 'No se encontró sesión activa.' });
        }
    };
    loadInitialData();
  }, [toast]);
  
  useEffect(() => {
    if (docType !== 'nota-credito' && selectedBranchId && allBranches.length > 0) {
      fetchCorrelative(selectedBranchId, docType as 'factura' | 'boleta');
    }
  }, [docType, selectedBranchId, allBranches.length, fetchCorrelative]);
  
  useEffect(() => {
    if (docType === 'nota-credito' && selectedBranchId && allBranches.length > 0) {
        fetchNCCorrelative(selectedBranchId, ncAffectedDocType);
    }
  }, [docType, selectedBranchId, ncAffectedDocType, allBranches.length, fetchNCCorrelative]);
  
  const handleFullReset = useCallback(() => {
    setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
    setCartItems([]);
    setPayments([{ id: Date.now(), method: 'Efectivo', amount: '' }]);
    setIsGenericClient(false);
    setLastSubmittedInvoice(null);
    setProcessingStatus('idle');
    setConfirmationData(null);
    setLogoForPrint(null);
    
    // Reset NC state
    setNcDate(new Date());
    setNcAffectedInvoice(null);
    setCreditNoteItems([]);
    setNcSearchValues({ serie: '', correlativo: '' });
    setNcMotive('');
    setNcReimbursementMethod('');
    
    if (userData && selectedBranchId && allBranches.length > 0) {
      if (docType === 'nota-credito') {
        fetchNCCorrelative(selectedBranchId, ncAffectedDocType);
      } else {
        fetchCorrelative(selectedBranchId, docType as 'factura' | 'boleta');
      }
    }
  }, [userData, selectedBranchId, docType, ncAffectedDocType, allBranches, fetchCorrelative, fetchNCCorrelative]);

  useEffect(() => {
    handleFullReset();
  }, [docType, handleFullReset]);
  
  useEffect(() => {
    if (isGenericClient) {
      setCurrentClient({ num_doc: '-', name: 'CLIENTES VARIOS', address: '', ubigeo: '' });
    } else {
      setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
    }
  }, [isGenericClient]);
  
  const filteredProducts = useMemo(() => {
    const branchIdNum = selectedBranchId ? Number(selectedBranchId) : null;
    if (!branchIdNum) return [];
    
    let productsByBranch = allProducts.filter(p => p.tienda_id === branchIdNum);

    if (productSearchTerm) {
        productsByBranch = productsByBranch.filter(p => 
            p.description.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
            p.code.toLowerCase().includes(productSearchTerm.toLowerCase())
        );
    }
    return productsByBranch;
  }, [allProducts, selectedBranchId, productSearchTerm]);

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [currentPage, filteredProducts]);
  
  useEffect(() => {
      setCurrentPage(1);
  }, [productSearchTerm]);


  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  
  const addPaymentMethod = () => setPayments([...payments, { id: Date.now(), method: 'Tarjeta', amount: '' }]);
  const removePaymentMethod = (id: number) => setPayments(payments.filter(p => p.id !== id));
  const updatePayment = (id: number, field: 'method' | 'amount', value: string) => setPayments(payments.map(p => p.id === id ? { ...p, [field]: value } : p));


  const totalPaid = useMemo(() => payments.reduce((acc, payment) => acc + (parseFloat(payment.amount || '0') || 0), 0), [payments]);

  const paymentStatus = useMemo(() => {
    if (cartItems.length === 0) return null;
    const difference = totalPaid - total;

    if (Math.abs(difference) < 0.01 && total > 0) {
      return { isComplete: true, amount: 0, text: `S/ 0.00`, label: 'Pagado', color: 'text-green-600' };
    } else if (difference > 0) {
      return { isComplete: true, amount: difference, text: `S/ ${difference.toFixed(2)}`, label: 'Vuelto', color: 'text-green-600' };
    } else {
      return { isComplete: false, amount: -difference, text: `S/ ${(-difference).toFixed(2)}`, label: 'Faltante', color: 'text-red-600' };
    }
  }, [total, totalPaid, cartItems]);


  const handleProductSelect = (product: Product) => {
    const salePriceWithoutTax = product.igv_type.startsWith('Gravado') ? product.price / 1.18 : product.price;

    const newItem: InvoiceItem = { 
        id: `${product.id}_${Date.now()}`, code: product.code, description: product.description, quantity: 1,
        unitPrice: salePriceWithoutTax, igv_type: product.igv_type, isPackage: false, unitCode: product.unit_cod || 'NIU'
    };
    
    const existingItemIndex = cartItems.findIndex(item => item.code === newItem.code && !item.isPackage);
    if (existingItemIndex > -1) {
        setCartItems(prev => prev.map((item, index) => index === existingItemIndex ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
        setCartItems(prev => [...prev, newItem]);
    }
    toast({ title: "Producto Añadido", description: `Se añadió "${newItem.description}".` });
  };
  
 const handleItemChange = (id: string, value: string) => {
    const newQuantity = parseInt(value, 10);
    if (!isNaN(newQuantity) && newQuantity >= 0) {
        setCartItems(prev => prev.map(item => item.id === id ? { ...item, quantity: newQuantity } : item));
    } else if (value === '') {
        setCartItems(prev => prev.map(item => item.id === id ? { ...item, quantity: 0 } : item));
    }
};


  const handleItemBlur = (id: string, value: number) => {
    if (value === 0) {
      setCartItems(prev => prev.filter(item => item.id !== id));
    }
  };

  const handleItemDelete = (id: string) => setCartItems(prev => prev.filter(item => item.id !== id));
  
   const handleOpenClientModal = async () => {
    if (processingStatus !== 'idle') handleFullReset();
    const { num_doc } = currentClient;
    if (!num_doc || isGenericClient) {
      const nextCodeResult = await getNextClientCode();
      setClientForModal({ code: nextCodeResult.data || '' });
      setIsClientModalOpen(true);
      return;
    }

    setIsSearchingClient(true);
    try {
      const tiendaId = userData?.role === 'Administrador' ? (selectedBranchId ? Number(selectedBranchId) : undefined) : userData?.tienda_id;
      const localResult = await findClientByDoc(num_doc, tiendaId);
      if (localResult.data) {
        setClientForModal(localResult.data);
      } else {
        const apiResult = await queryRucDni(num_doc);
        if (apiResult.data) {
          const nextCodeResult = await getNextClientCode();
          const clientDataForModal: Partial<Client> = {
            code: nextCodeResult.data || '',
            num_doc: apiResult.data.num_doc,
            name: apiResult.data.name,
            address: apiResult.data.address,
            ubigeo: apiResult.data.ubigeo,
          };
          setClientForModal(clientDataForModal);
        } else {
          const nextCodeResult = await getNextClientCode();
          setClientForModal({ num_doc, code: nextCodeResult.data || '' });
          toast({ variant: 'default', title: 'Cliente no encontrado', description: 'Por favor, registre los datos del nuevo cliente.' });
        }
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
      const nextCodeResult = await getNextClientCode();
      setClientForModal({ num_doc, code: nextCodeResult.data || '' });
    } finally {
      setIsSearchingClient(false);
      setIsClientModalOpen(true);
    }
  };
  
  const handleSaveClient = async (clientData: Partial<Client>) => {
    if (!clientData.num_doc) { toast({variant: 'destructive', title: 'Error', description: 'El número de documento es requerido.'}); return; }
    if (!clientData.ubigeo || clientData.ubigeo.trim() === '') {
        toast({variant: 'destructive', title: 'Error', description: 'El ubigeo es requerido. Por favor seleccione departamento, provincia y distrito.'});
        return;
    }
    
    // Inyectar el ID de la tienda actual al guardar desde el POS
    const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
    const finalData = { ...clientData, tienda_id: branchId ? Number(branchId) : null };

    const existing = await findClientByDoc(clientData.num_doc, branchId ? Number(branchId) : undefined);
    const result = existing.data?.id ? await updateClient(existing.data.id, finalData) : await createClientAction(finalData);

    if (result.error) { toast({variant: 'destructive', title: 'Error', description: `No se pudo guardar: ${result.error}`}) }
    else {
        toast({title: 'Éxito', description: `Cliente guardado.`});
        setIsClientModalOpen(false);
        const newClient = await findClientByDoc(clientData.num_doc, branchId ? Number(branchId) : undefined);
        if (newClient.data) setCurrentClient(newClient.data);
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
  
      if (successResult.error) {
        // Stop polling on error, but don't set error state yet, wait for error log poll
        return;
      }
      
      if (successResult.data?.sunat_success === true) {
        clearInterval(intervalId);
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
  
        const docCode = lastSubmittedInvoice.serie_correlativo.startsWith('FF') || lastSubmittedInvoice.serie_correlativo.startsWith('BB')
          ? '07'
          : (lastSubmittedInvoice.serie_correlativo.startsWith('F') ? '01' : '03');
  
        const seriePrefixToUpdate = docCode === '07' ? ncSeriePrefix : seriePrefix;
  
        await updateCorrelative(docCode, seriePrefixToUpdate, branchId);
  
        if (docCode === '07' && ncMotive !== '01') {
          await registerCreditNotePayment(lastSubmittedInvoice.serie_correlativo, -ncTotal, ncReimbursementMethod);
        }
  
        setProcessingStatus('success');
        setLastSubmittedInvoice(prev => ({ ...prev!, xml_request_base64: successResult.data.xml_request_base64 }));
  
        const configResult = await getSunatConfig();
        if (configResult.data?.logo_base64) {
          setLogoForPrint(configResult.data.logo_base64);
        }
        return;
      }
  
      if (lastSubmittedInvoice.lastErrorId !== null) {
        const errorResult = await checkForNewErrorLog(lastSubmittedInvoice.lastErrorId);
        if (errorResult.data?.error_details) {
          clearInterval(intervalId);
          setProcessingStatus('error');
          let parsedError = errorResult.data.error_details;
          try {
            if (typeof parsedError === 'string') parsedError = JSON.parse(parsedError);
            if (Array.isArray(parsedError)) parsedError = parsedError[0];
          } catch (e) {}
          setConfirmationData(prev => ({ ...prev!, errorDetails: parsedError }));
        }
      }
    };
  
    intervalId = setInterval(poll, pollInterval);
    return () => clearInterval(intervalId);
  }, [lastSubmittedInvoice, processingStatus, ncMotive, ncReimbursementMethod, ncSeriePrefix, ncTotal, seriePrefix, selectedBranchId, userData]);
  
   const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    if (docType === 'nota-credito') {
        await handleCreditNoteSubmit();
        return;
    }

    const branchId = selectedBranchId;
    if (!correlative || !serie || !seriePrefix || !branchId || !areClientDetailsComplete) {
        toast({ variant: "destructive", title: "Datos incompletos", description: "Revise los datos del comprobante, tienda, cliente y montos. Si es factura, el cliente debe tener dirección y ubigeo." });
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
        toast({ variant: "destructive", title: "Error de Configuración", description: "No se pudieron cargar los datos de la empresa." });
        setIsLoading(false);
        return;
    }
    
    const finalPayments = [];
    let remainingTotal = total;
    const paymentMethodsOrder = ['Yape', 'Plin', 'Tarjeta', 'Efectivo']; 

    const sortedPayments = [...payments].sort((a, b) => paymentMethodsOrder.indexOf(a.method) - paymentMethodsOrder.indexOf(b.method));

    for (const payment of sortedPayments) {
        if (remainingTotal <= 0.001) break;

        const paymentAmount = parseFloat(payment.amount || '0');
        if (isNaN(paymentAmount) || paymentAmount <= 0) continue;

        const amountToRegister = Math.min(paymentAmount, remainingTotal);
        
        finalPayments.push({
            monto: amountToRegister,
            metodo_pago: payment.method
        });
        remainingTotal -= amountToRegister;
    }


    const formattedDate = formatInTimeZone(new Date(), 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX");

    const clientUbigeo = isGenericClient ? companyData.ubigeo : currentClient.ubigeo;

    const fullSerie = `${seriePrefix}${serie}`;
    const documentNumber = `${fullSerie}-${String(correlative).padStart(8, '0')}`;

    const invoiceData = {
      ublVersion: "2.1", tipoOperacion: "0101", tipoDoc: tipoDocCod, serie: fullSerie, correlativo: String(correlative).padStart(8, '0'), fechaEmision: formattedDate, fecVencimiento: formattedDate,
      formaPago: { moneda: "PEN", tipo: "Contado" }, tipoMoneda: "PEN",
      client: { 
        tipoDoc: clientDocType, numDoc: currentClient.num_doc, rznSocial: currentClient.name, 
        address: { direccion: currentClient.address, ubigeo: clientUbigeo }, email: '' 
      },
      company: { 
          ruc: sunatConfig.ruc, razonSocial: sunatConfig.razon_social, nombreComercial: companyData.name,
          address: {
              direccion: companyData.direccion, provincia: companyData.province, departamento: companyData.department, distrito: companyData.district, ubigeo: companyData.razon_social,
          }
      },
      tienda_id: Number(branchId),
      mtoOperGravadas, mtoOperExoneradas, mtoOperInafectas, mtoIGV, valorVenta: mtoOperGravadas + mtoOperExoneradas + mtoOperInafectas, subTotal: total, mtoImpVenta: total,
      details: cartItems.map(item => {
        const isGravado = item.igv_type.startsWith('Gravado');
        const mtoValorUnitario = item.unitPrice;
        const mtoValorVenta = mtoValorUnitario * item.quantity;
        const lineIgv = isGravado ? mtoValorVenta * 0.18 : 0;
        const mtoPrecioUnitario = isGravado ? mtoValorUnitario * 1.18 : mtoValorUnitario;
        let tipAfeIgv;
        if (isGravado) tipAfeIgv = 10;
        else if (item.igv_type.startsWith('Exonerado')) tipAfeIgv = 20;
        else tipAfeIgv = 30;
        
        return { 
            codProducto: item.code, unidad: item.unitCode || 'NIU', descripcion: item.description, cantidad: item.quantity, 
            mtoValorUnitario, mtoValorVenta, mtoBaseIgv: isGravado ? mtoValorVenta : 0, 
            porcentajeIgv: isGravado ? 18 : 0, igv: lineIgv, tipAfeIgv, totalImpuestos: lineIgv, mtoPrecioUnitario 
        };
      }),
      legends: [{ code: "1000", value: totalInWords }],
      payments: finalPayments,
      config: {
        certificado: sunatConfig.certificate_pem, usuario_sol: sunatConfig.sol_user,
        clave_sol: sunatConfig.sol_pass, entorno: sunatConfig.environment,
      }
    };
    
    const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
    if (!API_URL) {
        toast({ variant: "destructive", title: "Error de Configuración", description: "La URL del webhook de n8n no está configurada." });
        setIsLoading(false);
        return;
    }
    
    try {
        const latestIdResult = await getLatestErrorLogId();
        const lastErrorId = latestIdResult.data ?? 0;

        const response = await fetch(API_URL, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(invoiceData) 
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error en la API: ${response.status} - ${errorText}`);
        }
        
        const responseData = await response.json();

        setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: responseData.xml_request_base64 || null, lastErrorId });
        setProcessingStatus('processing');
        setConfirmationData({ documentType: docType === 'factura' ? 'Factura' : 'Boleta', documentNumber });
        setIsConfirmationModalOpen(true);
    } catch (error: any) {
       toast({ variant: "destructive", title: "Error de Conexión", description: `No se pudo conectar con el servicio de facturación: ${error.message}` });
    } finally {
        setIsLoading(false);
    }
  };

  const isSaleProcessable = cartItems.length > 0 && !!paymentStatus?.isComplete && areClientDetailsComplete && !!selectedBranchId;

  // Credit Note Logic
    const handleSearchNCInvoice = async () => {
        if (!ncSearchValues.serie || !ncSearchValues.correlativo) {
            toast({ variant: 'destructive', title: 'Error', description: 'Por favor ingrese la serie y el correlativo.' });
            return;
        }
        if (processingStatus !== 'idle') handleFullReset();

        setIsSearchingNc(true);
        setNcAffectedInvoice(null);
        setCreditNoteItems([]);

        const serieCorrelativo = `${ncSearchValues.serie.toUpperCase()}-${ncSearchValues.correlativo}`;

        try {
            const invoiceResult = await getInvoiceDetails(serieCorrelativo);
            
            if (invoiceResult.error) {
                toast({ variant: 'destructive', title: 'Error', description: invoiceResult.error });
                setIsSearchingNc(false);
                return;
            }
            
            if(invoiceResult.data){
                 const { header, items, creditNoteItems: existingCNItems } = invoiceResult.data;
                 
                const returnedQuantities: { [key: string]: number } = {};
                existingCNItems.forEach(cnItem => {
                    const code = cnItem.codigo_producto;
                    const quantity = Math.abs(cnItem.cantidad);
                    returnedQuantities[code] = (returnedQuantities[code] || 0) + quantity;
                });
                
                const originalItemsWithAvailableQty = items.map(item => {
                    const originalQty = item.cantidad || 0;
                    const returnedQty = returnedQuantities[item.codigo_producto] || 0;
                    return {
                        ...item,
                        id: `orig-${item.codigo_producto}`,
                        isCreditNoteItem: false,
                        creditNoteOrigin: '',
                        motive: '',
                        cantidad: originalQty,
                        availableQuantity: originalQty - returnedQty,
                        originalQuantity: originalQty,
                        igv_type: 'Gravado - Operación Onerosa'
                    }
                });
                 
                const combinedItems = [
                    ...originalItemsWithAvailableQty,
                    ...existingCNItems.map(cnItem => ({
                        ...cnItem,
                        id: `cn-${cnItem.serie_correlativo_factura}-${cnItem.codigo_producto}`,
                        isCreditNoteItem: true,
                        creditNoteOrigin: cnItem.serie_correlativo_factura,
                        cantidad: -Math.abs(cnItem.cantidad),
                        valor_unitario: Math.abs(cnItem.valor_unitario),
                        total_linea: -Math.abs(cnItem.total_linea),
                        motive: cnItem.motive || 'Motivo no especificado',
                        igv_type: 'Gravado - Operación Onerosa'
                    }))
                ];
                 
                 setNcAffectedInvoice({ header, items: combinedItems });
                 setCreditNoteItems(combinedItems);
                 toast({ title: 'Comprobante encontrado', description: 'Se cargaron los datos de la factura y sus devoluciones.' });
            }

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Inesperado', description: error.message });
        } finally {
            setIsSearchingNc(false);
        }
    };

    const handleDeleteCreditNoteItem = (itemToDelete: CreditNoteItem) => {
        setCreditNoteItems(prev => prev.filter(item => item.id !== itemToDelete.id));
    };

    const handleCreditNoteItemChange = (itemId: string, newQuantity: number) => {
        setCreditNoteItems(prev =>
            prev.map(item => {
                if (item.id === itemId && !item.isCreditNoteItem) {
                    const available = item.availableQuantity ?? 0;
                    const finalQuantity = Math.max(0, Math.min(newQuantity, available));
                    return { ...item, cantidad: finalQuantity };
                }
                return item;
            })
        );
    };

    const handleCreditNoteSubmit = async () => {
        const branchId = userData?.role === 'Administrador' ? selectedBranchId : userData?.tienda_id;
        const isReimbursementValid = ncMotive === '01' || (ncMotive !== '01' && !!ncReimbursementMethod);

        if (!ncAffectedInvoice || !ncMotive || !isReimbursementValid || !userData || !branchId || !ncCorrelative) {
            toast({ variant: "destructive", title: "Datos incompletos", description: "Por favor, complete todos los campos requeridos para la Nota de Crédito." });
            return;
        }

        const itemsToSubmit = creditNoteItems.filter(item => !item.isCreditNoteItem && item.cantidad > 0 && (item.availableQuantity ?? 0) > 0);
        if (itemsToSubmit.length === 0) {
            toast({ variant: "destructive", title: "Sin productos", description: "Debe haber al menos un producto con cantidad a devolver para generar la nota de crédito." });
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

        const fullSerie = `${ncSeriePrefix}${ncSerie}`;
        const currentCorrelative = String(ncCorrelative).padStart(8, '0');
        const documentNumber = `${fullSerie}-${currentCorrelative}`;
        const formattedDate = new Date().toISOString();
        const motiveDescription = creditNoteMotives[ncMotive] || 'Otros';

        const isClienteVarios = ncAffectedInvoice.header.Ruc === '-';
        const clientUbigeo = isClienteVarios ? companyData.ubigeo : ncAffectedInvoice.header.cliente_ubigeo;
        const clientTipoDoc = isClienteVarios ? '0' : (ncAffectedInvoice.header.Ruc.length === 11 ? '6' : '1');
        
        const finalReimbursementMethod = ncMotive === '01' ? 'Anulacion' : ncReimbursementMethod;

        const creditNoteData = {
          ublVersion: "2.1", tipoDoc: "07", serie: fullSerie, correlativo: currentCorrelative, fechaEmision: formattedDate,
          tipDocAfectado: ncAffectedInvoice.header.tipo_comprobante, numDocfectado: ncAffectedInvoice.header.serie_correlativo,
          codMotivo: ncMotive, desMotivo: motiveDescription, tipoMoneda: "PEN",
          client: { tipoDoc: clientTipoDoc, numDoc: isClienteVarios ? '-' : Number(ncAffectedInvoice.header.Ruc), rznSocial: ncAffectedInvoice.header.cliente_nombre, address: { ubigeo: clientUbigeo } },
          company: { ruc: sunatConfig.ruc, razonSocial: sunatConfig.razon_social, nombreComercial: companyData.name, address: { direccion: companyData.direccion, provincia: companyData.province, departamento: companyData.department, distrito: companyData.district, ubigeo: companyData.razon_social } },
          tienda_id: Number(branchId),
          mtoOperGravadas: ncSubTotal, mtoIGV: ncIgv, totalImpuestos: ncIgv, mtoImpVenta: ncTotal,
          details: itemsToSubmit.map(item => ({
            codProducto: item.codigo_producto, descripcion: item.descripcion_producto, cantidad: item.cantidad,
            unidad: "NIU", mtoValorUnitario: item.valor_unitario, mtoValorVenta: item.valor_unitario * item.cantidad,
            mtoBaseIgv: item.valor_unitario * item.cantidad, porcentajeIgv: 18, igv: item.valor_unitario * item.cantidad * 0.18,
            tipAfeIgv: 10, totalImpuestos: item.valor_unitario * item.cantidad * 0.18, mtoPrecioUnitario: item.valor_unitario * 1.18,
          })),
          legends: [ { code: "1000", value: ncTotalInWords } ],
          payments: [{ monto: -ncTotal, metodo_pago: finalReimbursementMethod }],
          config: { certificado: sunatConfig.certificate_pem, usuario_sol: sunatConfig.sol_user, clave_sol: sunatConfig.sol_pass, entorno: sunatConfig.environment }
        };

        try {
            const latestIdResult = await getLatestErrorLogId();
            const lastErrorId = latestIdResult.data ?? 0;

            const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
            if (!API_URL) throw new Error("La URL del webhook de n8n no está configurada.");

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
           toast({ variant: "destructive", title: "Error de Conexión", description: `No se pudo conectar con el servicio de facturación: ${error.message}` });
        } finally {
            setIsLoading(false);
        }
    };
    
    useEffect(() => {
        if (ncMotive === '01') { 
            setNcReimbursementMethod('Anulacion');
            if (ncAffectedInvoice) {
                setCreditNoteItems(prev => prev.map(item => item.isCreditNoteItem ? item : {...item, cantidad: item.originalQuantity || 0}))
            }
        } else if (ncMotive) { 
            if (ncReimbursementMethod === 'Anulacion') {
                setNcReimbursementMethod(''); 
            }
        } else {
            setNcReimbursementMethod('');
        }
    }, [ncMotive, ncReimbursementMethod, ncAffectedInvoice]);
    
    const isEmissionButtonDisabled = isLoading || processingStatus !== 'idle' || (docType === 'nota-credito' 
        ? (!ncAffectedInvoice || !ncMotive || (ncMotive !== '01' && !ncReimbursementMethod) || ncTotal <= 0) 
        : (cartItems.length === 0 || !paymentStatus?.isComplete || !areClientDetailsComplete)
    );

    const handleCloseConfirmationModal = () => {
        setIsConfirmationModalOpen(false);
        handleFullReset();
    };

    const handleRetrySubmit = async () => {
        setIsConfirmationModalOpen(false);
        setProcessingStatus('idle');
        setLastSubmittedInvoice(null);
        setConfirmationData(null);
        await handleSubmit(new Event('submit') as any);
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
    <>
    <div className="grid grid-cols-1 lg:grid-cols-5 h-screen bg-slate-100 dark:bg-slate-900 text-foreground">
       <div className="lg:col-span-2 flex flex-col p-2 md:p-3 gap-2 h-screen">
          <div className="p-1 flex-shrink-0">
            <header className="flex items-center justify-between gap-2">
                <Button variant="outline" asChild size="sm">
                    <Link href="/app/dashboard">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Volver
                    </Link>
                </Button>
                <div className='flex items-center gap-2'>
                    {userData?.role === 'Administrador' && (
                        <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                            <SelectTrigger className="w-[150px] h-9">
                                <SelectValue placeholder="Tienda..." />
                            </SelectTrigger>
                            <SelectContent>
                                {allBranches.map(branch => <SelectItem key={branch.id} value={branch.id.toString()}><Store className="mr-2 h-4 w-4 inline-block"/>{branch.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    )}
                </div>
            </header>
          </div>

          <div className="flex-shrink-0 flex flex-col sm:flex-row flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 border border-muted rounded-md p-0.5">
                  <Button variant={docType === 'boleta' ? 'default' : 'ghost'} onClick={() => setDocType('boleta')} className="h-7 px-2 text-xs">
                      <Receipt className="mr-1 h-3 w-3"/> Boleta
                  </Button>
                  <Button variant={docType === 'factura' ? 'default' : 'ghost'} onClick={() => setDocType('factura')} className="h-7 px-2 text-xs">
                      <FileText className="mr-1 h-3 w-3"/> Factura
                  </Button>
                  <Button variant={docType === 'nota-credito' ? 'default' : 'ghost'} onClick={() => setDocType('nota-credito')} className="h-7 px-2 text-xs">
                      <FileMinus className="mr-1 h-3 w-3"/> N. Crédito
                  </Button>
              </div>
              <Input 
                value={isLoadingCorrelative || isLoadingNcCorrelative ? 'Cargando...' : ((docType === 'nota-credito' ? ncCorrelative : correlative) ? `${docType === 'nota-credito' ? ncSeriePrefix + ncSerie : seriePrefix + serie}-${String(docType === 'nota-credito' ? ncCorrelative : correlative).padStart(8, '0')}` : 'Seleccione tienda')} 
                readOnly 
                className="text-center font-bold text-sm h-8 bg-muted/80 flex-1 min-w-[150px]" 
              />
          </div>
          
          {docType === 'nota-credito' ? (
               <div className="flex-1 flex flex-col min-h-0 space-y-4">
                    <Card>
                        <CardHeader className="p-4 pb-2">
                            <Label>Documento a Modificar</Label>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                            <div className="flex flex-wrap gap-2 items-end">
                                <div className="space-y-1 flex-shrink-0">
                                    <Label className="text-xs">Tipo Doc.</Label>
                                    <Select value={ncAffectedDocType} onValueChange={(v) => setNcAffectedDocType(v as 'factura' | 'boleta')}>
                                        <SelectTrigger className="h-9 w-[110px]"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="factura">Factura</SelectItem>
                                            <SelectItem value="boleta">Boleta</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className='space-y-1 flex-1 min-w-[80px]'>
                                    <Label className="text-xs">Serie</Label>
                                    <Input className="h-9 w-full" placeholder="F001" value={ncSearchValues.serie} onChange={(e) => setNcSearchValues(p => ({...p, serie: e.target.value}))}/>
                                </div>
                                <div className='space-y-1 flex-1 min-w-[100px]'>
                                    <Label className="text-xs">Correlativo</Label>
                                    <Input className="h-9 w-full" placeholder="Correlativo" value={ncSearchValues.correlativo} onChange={(e) => setNcSearchValues(p => ({...p, correlativo: e.target.value}))}/>
                                </div>
                                <Button size="icon" onClick={handleSearchNCInvoice} disabled={isSearchingNc} className="flex-shrink-0 h-9 w-9">
                                    {isSearchingNc ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4"/>}
                                </Button>
                                <div className="space-y-1 flex-1 min-w-[150px]">
                                    <Label className="text-xs">Motivo de Emisión</Label>
                                    <Select value={ncMotive} onValueChange={setNcMotive} required>
                                        <SelectTrigger className="h-9"><SelectValue placeholder="Seleccionar motivo"/></SelectTrigger>
                                        <SelectContent>
                                        {Object.entries(creditNoteMotives).map(([code, desc]) => <SelectItem key={code} value={code}>{desc}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                   <div className="flex-1 border rounded-md min-h-0 flex flex-col">
                      <div className="flex-shrink-0">
                          <Table>
                              <TableHeader className="sticky top-0 bg-muted z-10">
                                  <TableRow>
                                      <TableHead className="p-1 text-xs w-[70px]">Cant.</TableHead>
                                      <TableHead className="p-1 text-xs">Producto</TableHead>
                                      <TableHead className="p-1 text-xs text-right w-[85px]">Total S/</TableHead>
                                      <TableHead className="p-1 text-xs text-center w-[40px]">-</TableHead>
                                  </TableRow>
                              </TableHeader>
                          </Table>
                      </div>
                      <ScrollArea className="flex-1">
                          {ncAffectedInvoice ? (
                              <Table>
                                  <TableBody>
                                    {creditNoteItems.map(item => {
                                        const isFullyReturned = !item.isCreditNoteItem && (item.availableQuantity !== undefined && item.availableQuantity <= 0);
                                        const unitPriceWithTax = (item.igv_type || 'Gravado').startsWith('Gravado')
                                            ? Math.abs(item.valor_unitario) * 1.18
                                            : Math.abs(item.valor_unitario);
                                        const totalLineWithTax = unitPriceWithTax * Math.abs(item.cantidad);

                                        return (
                                        <TableRow key={item.id} className={cn(item.isCreditNoteItem && "bg-red-50 hover:bg-red-100/60 dark:bg-red-900/10 dark:hover:bg-red-900/20")}>
                                            <TableCell className="p-1 w-[70px]">
                                                <Input
                                                    type="number"
                                                    value={item.cantidad || ''}
                                                    onChange={(e) => handleCreditNoteItemChange(item.id, parseInt(e.target.value, 10))}
                                                    className="h-8 w-16 text-center"
                                                    readOnly={item.isCreditNoteItem}
                                                    disabled={isFullyReturned}
                                                />
                                            </TableCell>
                                            <TableCell className="p-1 text-xs">
                                                <p>{item.descripcion_producto}</p>
                                                {item.isCreditNoteItem && <span className="text-red-700">({item.motive || 'Devuelto'} en N.C. {item.creditNoteOrigin})</span>}
                                                {isFullyReturned && <Badge variant="destructive">DEVUELTO</Badge>}
                                                {!item.isCreditNoteItem && !isFullyReturned && item.availableQuantity !== undefined && <span className="text-blue-600">Disp: {item.availableQuantity}</span>}
                                            </TableCell>
                                            <TableCell className={cn("p-1 text-right w-[85px] font-semibold", item.isCreditNoteItem && "text-red-600")}>
                                                {item.isCreditNoteItem && '-'}S/ {totalLineWithTax.toFixed(2)}
                                            </TableCell>
                                            <TableCell className="p-1 text-center w-[40px]">
                                                <Button size="icon" variant="ghost" onClick={() => handleDeleteCreditNoteItem(item)} className="h-8 w-8" disabled={isFullyReturned || item.isCreditNoteItem}>
                                                    <Trash2 className={cn("h-4 w-4", isFullyReturned || item.isCreditNoteItem ? "text-muted-foreground" : "text-destructive")} />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                        )
                                    })}
                                  </TableBody>
                              </Table>
                          ) : (
                              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-muted-foreground h-full">
                                  <Archive className="h-12 w-12 mb-4"/>
                                  <p className="font-semibold">Busque un comprobante</p>
                                  <p className="text-sm">Ingrese la serie y correlativo del documento que desea modificar.</p>
                              </div>
                          )}
                        </ScrollArea>
                    </div>

                  <div className="space-y-2 flex-shrink-0">
                      <Label>Gestión de Reembolso</Label>
                      <Select value={ncReimbursementMethod} onValueChange={setNcReimbursementMethod} required disabled={ncMotive === '01'}>
                          <SelectTrigger><SelectValue placeholder={ncMotive === '01' ? 'Anulación (Automático)' : "Seleccionar reembolso..."} /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(reimbursementMethods).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
                          </SelectContent>
                      </Select>
                  </div>
              </div>
          ) : (
            <>
             <div className="flex-shrink-0 space-y-1">
              <div className="flex items-center justify-between">
                  <Label className="text-xs">Cliente</Label>
                  {!isGenericClient && !areClientDetailsComplete && !!currentClient.num_doc && <span className="text-xs font-semibold text-red-600">Datos Incompletos</span>}
                  {!isGenericClient && areClientDetailsComplete && <span className="text-xs font-semibold text-green-600">Datos Completos</span>}
              </div>
               <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <Input id="client-doc" placeholder="DNI/RUC" className="w-28 flex-shrink-0 h-9" value={currentClient.num_doc || ''} onChange={(e) => setCurrentClient(p => ({...p, num_doc: e.target.value}))} disabled={isGenericClient} />
                  <Input id="client-name" placeholder="Nombre o Razón Social" value={currentClient.name || ''} readOnly className="bg-muted/50 flex-grow h-9" />
                   <Button type="button" variant="outline" size="icon" onClick={handleOpenClientModal} disabled={isSearchingClient || isGenericClient} className="h-9 w-9 flex-shrink-0">
                    {isSearchingClient ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                  <div className="flex items-center space-x-1 pl-1">
                      <Switch id="generic-client-switch" checked={isGenericClient} onCheckedChange={setIsGenericClient} />
                      <Label htmlFor="generic-client-switch" className="text-xs">Varios</Label>
                  </div>
              </div>
            </div>
          
            <div className="flex-1 border rounded-md min-h-0 flex flex-col">
              <div className="flex-shrink-0">
                  <Table>
                      <TableHeader className="sticky top-0 bg-muted z-10">
                          <TableRow>
                              <TableHead className="p-1 w-[70px]">Cant.</TableHead>
                              <TableHead className="p-1">Producto</TableHead>
                              <TableHead className="p-1 text-right w-[85px]">Total S/</TableHead>
                              <TableHead className="p-1 text-center w-[40px]">-</TableHead>
                          </TableRow>
                      </TableHeader>
                  </Table>
              </div>
              <div className="overflow-y-auto flex-1">
                  <Table>
                      <TableBody>
                          {cartItems.length > 0 ? cartItems.map(item => (
                              <TableRow key={item.id}>
                                  <TableCell className="p-1 w-[70px]">
                                      <Input 
                                        type="number" 
                                        value={item.quantity === 0 ? '' : item.quantity} 
                                        onChange={(e) => handleItemChange(item.id, e.target.value)} 
                                        onBlur={() => handleItemBlur(item.id, item.quantity)}
                                        className="h-8 w-16 text-center" 
                                      />
                                  </TableCell>
                                  <TableCell className="p-1">
                                      <p className="font-semibold text-sm leading-tight">{item.description}</p>
                                      <p className="text-xs text-muted-foreground">S/ {(item.unitPrice * 1.18).toFixed(2)}</p>
                                  </TableCell>
                                  <TableCell className="p-1 font-bold text-right w-[85px]">{ (item.quantity * item.unitPrice * 1.18).toFixed(2)}</TableCell>
                                  <TableCell className="p-1 text-center w-[40px]">
                                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleItemDelete(item.id)}>
                                          <XCircle className="h-4 w-4"/>
                                      </Button>
                                  </TableCell>
                              </TableRow>
                          )) : (
                          <TableRow>
                                  <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                                  <div className="flex flex-col items-center justify-center gap-2">
                                          <ShoppingCart className="h-8 w-8" />
                                          <span>El carrito está vacío</span>
                                  </div>
                                  </TableCell>
                          </TableRow>
                          )}
                      </TableBody>
                  </Table>
              </div>
          </div>
          
          <div className="border-t mt-auto pt-2 space-y-2 flex-shrink-0">
            <Label className="font-semibold text-xs">Métodos de Pago</Label>
            {payments.map((payment, index) => (
              <div key={payment.id} className="flex gap-2 items-center">
                <Select value={payment.method} onValueChange={(value) => updatePayment(payment.id, 'method', value)}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>{paymentMethods.map(pm => <SelectItem key={pm.id} value={pm.id}>{pm.label}</SelectItem>)}</SelectContent>
                </Select>
                <Input type="number" placeholder="Monto" value={payment.amount} onChange={(e) => updatePayment(payment.id, 'amount', e.target.value)} className="w-full h-9"/>
                {payments.length > 1 ? (
                     <Button variant="ghost" size="icon" onClick={() => removePaymentMethod(payment.id)} className="h-9 w-9"><XCircle className="h-4 w-4 text-destructive" /></Button>
                ) : (
                    <Button type="button" variant="outline" size="icon" onClick={addPaymentMethod} className="h-9 w-9 flex-shrink-0">
                        <Plus className="h-4 w-4" />
                    </Button>
                )}
              </div>
            ))}
          </div>
          </>
        )}

          <div className="border-t pt-1 space-y-1 flex-shrink-0">
            {docType === 'nota-credito' ? (
                <>
                    <div className="flex justify-between text-xs text-muted-foreground"><span>Subtotal</span><span>S/ {ncSubTotal.toFixed(2)}</span></div>
                    <div className="flex justify-between text-xs text-muted-foreground"><span>IGV (18%)</span><span>S/ {ncIgv.toFixed(2)}</span></div>
                    <div className="flex justify-between font-bold text-2xl text-primary"><span>TOTAL</span><span>S/ {ncTotal.toFixed(2)}</span></div>
                </>
            ) : (
                <>
                    <div className="flex justify-between text-xs text-muted-foreground"><span>Subtotal</span><span>S/ {mtoOperGravadas.toFixed(2)}</span></div>
                    <div className="flex justify-between text-xs text-muted-foreground"><span>IGV (18%)</span><span>S/ {mtoIGV.toFixed(2)}</span></div>
                    <div className="flex justify-between font-bold text-2xl text-primary"><span>TOTAL</span><span>S/ {total.toFixed(2)}</span></div>
                    {cartItems.length > 0 && paymentStatus && <div className={cn("flex justify-between font-bold p-1 rounded-md text-lg", paymentStatus.color)}><span className="capitalize">{paymentStatus.label.toLowerCase()}</span><span className="font-mono">{paymentStatus.text}</span></div>}
                </>
            )}
             <Button className="w-full h-12 text-base" size="lg" disabled={isEmissionButtonDisabled} onClick={handleSubmit}>
               {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Procesando...</> : `Procesar ${docType === 'nota-credito' ? 'Nota de Crédito' : 'Venta'}`}
             </Button>
          </div>
      </div>

      <div className={cn("lg:col-span-3 p-2 md:p-4 flex flex-col h-screen", docType === 'nota-credito' && "opacity-20 pointer-events-none")}>
        <Card className="h-full flex-1 flex flex-col shadow-lg">
            <CardHeader className="p-2 md:p-4 flex-shrink-0">
                <Input 
                  placeholder="Buscar producto por nombre o código..." 
                  className="w-full"
                  value={productSearchTerm}
                  onChange={(e) => setProductSearchTerm(e.target.value)}
                />
            </CardHeader>
            <CardContent className="p-2 md:p-4 flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto">
                  {loadingProducts ? (
                    <div className="flex items-center justify-center h-full"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>
                  ) : !selectedBranchId && userData?.role === 'Administrador' ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground p-8">
                      <Store className="h-12 w-12 mb-4" />
                      <p className="font-semibold">Seleccione una tienda</p>
                      <p className="text-sm">Por favor, elija una sucursal en la parte superior para ver su catálogo.</p>
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground p-8">
                      <PackageSearch className="h-12 w-12 mb-4" />
                      <p className="font-semibold">{productSearchTerm ? 'No se encontraron productos' : 'No hay productos en esta tienda'}</p>
                      <p className="text-sm">{productSearchTerm ? 'Intente con otro término de búsqueda.' : 'Añada productos al catálogo de esta sucursal.'}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                        {paginatedProducts.map(product => (
                             <Card key={product.id} className="overflow-hidden group cursor-pointer hover:border-primary transition-colors flex flex-col" onClick={() => handleProductSelect(product)}>
                                <div className="relative w-full aspect-square bg-muted">
                                  {product.url_imagen ? (
                                    <Image src={product.url_imagen} alt={product.description} fill={true} style={{objectFit: "cover"}} />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-muted">
                                      <PackageSearch className="w-1/2 h-1/2 text-muted-foreground" />
                                    </div>
                                  )}
                                </div>
                                <div className="p-2 flex-grow flex flex-col">
                                    <p className="font-bold text-xs truncate group-hover:text-primary flex-grow">{product.description}</p>
                                    <div className="flex items-center justify-between mt-1">
                                        <Badge variant={product.stock && product.stock > 10 ? 'default' : 'destructive'} className={cn("text-xs px-1.5 py-0.5", product.stock && product.stock > 10 && "bg-green-600 border-transparent text-white")}>{product.stock}</Badge>
                                        <p className="font-extrabold text-sm">S/{product.price.toFixed(2)}</p>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                  )}
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-center pt-4 border-t mt-4 flex-shrink-0">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem><PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }} className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}/></PaginationItem>
                      <PaginationItem><span className="font-semibold text-sm">Página {currentPage} de {totalPages}</span></PaginationItem>
                      <PaginationItem><PaginationNext href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}/></PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </CardContent>
        </Card>
      </div>
    </div>
    <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle>Añadir/Editar Cliente</DialogTitle><DialogDescription>Rellene los datos para registrar un nuevo cliente en el sistema.</DialogDescription></DialogHeader>
          <ClientForm onSave={handleSaveClient} onCancel={() => setIsClientModalOpen(false)} client={clientForModal} />
        </DialogContent>
      </Dialog>
      {confirmationData && (
        <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); }}>
          <DialogContent className="sm:max-w-md" onInteractOutside={(e) => { if (processingStatus === 'processing') e.preventDefault(); }}>
            <DialogHeader className="items-center text-center">
                <div className={cn("rounded-full p-3", processingStatus === 'success' ? 'bg-green-100' : (processingStatus === 'error' || processingStatus === 'timeout') ? 'bg-red-100' : 'bg-blue-100' )}>
                  {processingStatus === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}
                  {processingStatus === 'success' && <CheckCircle className="h-8 w-8 text-green-500" />}
                  {(processingStatus === 'error' || processingStatus === 'timeout') && <AlertTriangle className="h-8 w-8 text-red-500" />}
                </div>
                <DialogTitle className="text-xl">
                  {processingStatus === 'processing' && 'Procesando Comprobante'}
                  {processingStatus === 'success' && 'Comprobante Aceptado'}
                  {(processingStatus === 'error' || processingStatus === 'timeout') && 'Error en el Procesamiento'}
                </DialogTitle>
                {processingStatus === 'error' && confirmationData.errorDetails && confirmationData.errorDetails.estado_sunat && (
                    <p className="text-lg font-semibold text-destructive">{confirmationData.errorDetails.estado_sunat}</p>
                )}
            </DialogHeader>
            <div className="p-4 space-y-4 text-center">
                <div className="text-muted-foreground">{confirmationData.documentType} N° <Badge variant="secondary" className="text-base">{confirmationData.documentNumber}</Badge></div>
                {processingStatus === 'processing' && <p className="text-muted-foreground">Enviando a SUNAT y esperando respuesta...</p>}
                {processingStatus === 'success' && <p className="text-green-600 font-semibold">¡El comprobante fue aceptado por SUNAT!</p>}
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
                <Button onClick={handleCloseConfirmationModal} variant="outline" className="w-full">Finalizar y Crear Otro</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
      {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={logoForPrint} />)}
    </>
  );
}
