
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
import { Archive, PlusCircle, Search, Info, CalendarIcon, CheckCircle, Loader2, AlertTriangle, Printer, Receipt, FileText, Store, Code, MessageSquareWarning, ShieldCheck, FileWarning, AlertCircle as AlertCircleIcon } from "lucide-react";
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
import { getCorrelative, updateCorrelative, checkForSuccess, getLatestErrorLogId, checkForNewErrorLog } from '@/app/app/invoices/actions';
import { createClient as createClientAction, getNextClientCode, updateClient, queryRucDni, findClientByDoc } from '@/app/app/clients/actions';
import { getSunatConfig } from '@/app/app/empresas/configuracion-sunat/actions';
import { ProductSelectionModal } from './product-selection-modal';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import type { Client } from '@/app/app/clients/page';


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

  const [currentClient, setCurrentClient] = useState<Partial<Client> & { ubigeo?: string | null }>({
    num_doc: '',
    name: '',
    address: '',
    ubigeo: '',
  });
  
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
  
  const mtoOperGravadas = items.filter(item => item.igv_type.startsWith('Gravado')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoOperExoneradas = items.filter(item => item.igv_type.startsWith('Exonerado')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoOperInafectas = items.filter(item => item.igv_type.startsWith('Inafecto')).reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const mtoIGV = mtoOperGravadas * 0.18;
  const total = mtoOperGravadas * 1.18 + mtoOperExoneradas + mtoOperInafectas;
  const totalInWords = numberToWords(total);
  const tipoDocCod = type === 'factura' ? '01' : '03';
  
  const totalPaid = useMemo(() => {
    return selectedPayments.reduce((acc, method) => {
        const amount = parseFloat(paymentAmounts[method] || '0');
        return acc + (isNaN(amount) ? 0 : amount);
    }, 0);
  }, [paymentAmounts, selectedPayments]);

  const paymentStatus = useMemo(() => {
    if (items.length === 0) return null;
    const difference = totalPaid - total;
    
    if (Math.abs(difference) < 0.01 && total > 0) {
        if (selectedPayments.length === 1 && totalPaid > total) {
             return { isComplete: true, amount: difference, text: `S/ ${difference.toFixed(2)}`, label: 'VUELTO', color: 'text-green-600' };
        }
         return { isComplete: true, amount: 0, text: `S/ 0.00`, label: 'PAGADO', color: 'text-green-600' };
    } else if (difference > 0.01) { // Overpaid
        return { isComplete: true, amount: difference, text: `S/ ${difference.toFixed(2)}`, label: 'VUELTO', color: 'text-green-600' };
    } else { // Underpaid
        return { isComplete: false, amount: -difference, text: `S/ ${(-difference).toFixed(2)}`, label: 'FALTANTE', color: 'text-red-600' };
    }
  }, [total, totalPaid, items, selectedPayments]);

  const areClientDetailsComplete = useMemo(() => {
    if (isGenericClient) return true;
    
    const hasBaseInfo = !!currentClient.num_doc && !!currentClient.name;
    const requiresAddressAndUbigeo = type === 'factura' || (type === 'boleta' && total > 700);
    
    if (requiresAddressAndUbigeo) {
        return hasBaseInfo && !!currentClient.address && !!currentClient.ubigeo;
    }
    
    return hasBaseInfo;
  }, [currentClient, isGenericClient, type, total]);

  const fetchCorrelative = useCallback(async (user: any, branchId: string) => {
    setIsLoadingCorrelative(true);
    setCorrelative(null);
    setSerie('');
    setSeriePrefix('');

    const branch = allBranches.find(b => b.id.toString() === branchId);
    if (!branch?.serie_prefijo) {
      toast({ variant: 'destructive', title: 'Error de Configuración', description: 'La tienda seleccionada no tiene un prefijo de serie configurado.' });
      setIsLoadingCorrelative(false);
      return;
    }
    
    const baseDocPrefix = type === 'factura' ? 'F' : 'B';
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
        
        setSeriePrefix(finalSeriePrefix);
        setSerie(String(currentSerieNum).padStart(2, '0'));
        setCorrelative(nextCorr);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error de Conexión', description: `No se pudo obtener el correlativo para la serie ${finalSeriePrefix}: ${error.message}` });
    } finally {
      setIsLoadingCorrelative(false);
    }
  }, [type, tipoDocCod, toast, allBranches]);
  
  useEffect(() => {
    const loadInitialData = async () => {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            try {
                const user = JSON.parse(storedUser);
                setUserData(user);

                const { data: branchesData, error } = await supabaseClient.from('empresas').select('*');
                if (error) throw new Error('No se pudieron cargar las tiendas.');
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
        fetchCorrelative(userData, userData.tienda_id.toString());
    } else if (userData?.role === 'Administrador' && selectedBranchId && allBranches.length > 0) {
        fetchCorrelative(userData, selectedBranchId);
    }
  }, [userData, selectedBranchId, fetchCorrelative, allBranches]);
  
   useEffect(() => {
    if (isGenericClient) {
      setCurrentClient({
        num_doc: '-',
        name: 'CLIENTES VARIOS',
        address: '',
        ubigeo: '',
      });
      setClientDocType('0');
    } else {
      setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
      setClientDocType(type === 'factura' ? '6' : '1');
    }
  }, [isGenericClient, type]);

  const handleFullReset = useCallback(() => {
    setCurrentClient({ num_doc: '', name: '', address: '', ubigeo: '' });
    setItems([]);
    setDate(new Date());
    setSelectedPayments(['Efectivo']);
    setPaymentAmounts({});
    setLastSubmittedInvoice(null);
    setProcessingStatus('idle');
    setConfirmationData(null);
    setIsGenericClient(false);
    setLogoForPrint(null);
    if (userData?.role === 'Administrador') {
        setSelectedBranchId('');
        setCorrelative(null);
        setSerie('');
        setSeriePrefix('');
    } else if (userData?.tienda_id) {
        fetchCorrelative(userData, userData.tienda_id.toString());
    }
  }, [userData, fetchCorrelative]);
  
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
            const branchId = userData?.role === 'Administrador' ? selectedBranchId : String(userData?.tienda_id || '');
            await updateCorrelative(tipoDocCod, seriePrefix, branchId);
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
}, [lastSubmittedInvoice, processingStatus, userData, selectedBranchId, tipoDocCod, seriePrefix]);

  const handleProductSelect = (product: Product, selection: 'unit' | ProductPackage | 'box') => {
    if (processingStatus !== 'idle') handleFullReset();

    let salePriceWithoutTax: number;
    let description: string;
    let isPackage = false;
    let finalPrice: number;
    const baseUnitIgvType: string = product.igv_type;
    let unitCode = product.unit_cod || 'NIU';

    if (selection === 'unit') {
        finalPrice = product.price;
        description = product.description;
    } else if (selection === 'box') {
        const productWithBox = product as (Product & {box_price: number | null, box_units: number | null});
        finalPrice = productWithBox.box_price || 0;
        description = `${product.description} (Paquete: Precio 2 x${productWithBox.box_units || 1})`;
        isPackage = true;
    } else { // ProductPackage
        finalPrice = selection.price;
        description = `${product.description} (Paquete: ${selection.name})`;
        isPackage = true;
    }
    
    salePriceWithoutTax = baseUnitIgvType.startsWith('Gravado') ? finalPrice / 1.18 : finalPrice;
    
    const newItem: InvoiceItem = { 
        id: `${product.id}_${selection === 'unit' ? 'unit' : (selection === 'box' ? 'box' : selection.id)}_${Date.now()}`, 
        code: product.code, 
        description: description, 
        quantity: 1,
        unitPrice: salePriceWithoutTax,
        igv_type: baseUnitIgvType,
        isPackage: isPackage,
        unitCode: unitCode
    };

    const existingItemIndex = isPackage ? -1 : items.findIndex(item => item.code === newItem.code && !item.isPackage);

    if (existingItemIndex > -1) {
        setItems(prevItems => {
            const newItems = [...prevItems];
            newItems[existingItemIndex].quantity += newItem.quantity;
            return newItems;
        });
    } else {
        setItems(prevItems => [...prevItems, newItem]);
    }
    
    toast({
        title: "Producto Añadido",
        description: `Se añadió "${newItem.description}" al comprobante.`,
    });
  };
  
  const handleItemChange = (id: string, field: keyof InvoiceItem, value: any) => setItems(prevItems => prevItems.map(item => item.id === id ? { ...item, [field]: value } : item));
  const handleItemDelete = (id: string) => setItems(prevItems => prevItems.filter(item => item.id !== id));
  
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
      const tiendaId = userData?.role === 'Colaborador' ? userData.tienda_id : (selectedBranchId ? Number(selectedBranchId) : undefined);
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
    if (!clientData.num_doc) {
        toast({variant: 'destructive', title: 'Error', description: 'El número de documento es requerido.'});
        return;
    }
    if (!clientData.ubigeo || clientData.ubigeo.trim() === '') {
        toast({
            variant: 'destructive',
            title: 'Información Incompleta',
            description: 'El Ubigeo es obligatorio. Por favor, seleccione departamento, provincia y distrito.'
        });
        return;
    }

    const tiendaId = userData?.role === 'Colaborador' ? userData.tienda_id : (selectedBranchId ? Number(selectedBranchId) : null);
    const existingClientResult = await findClientByDoc(clientData.num_doc, tiendaId || undefined);
    let result;

    if (existingClientResult.data?.id) {
        result = await updateClient(existingClientResult.data.id, { ...clientData, tienda_id: tiendaId });
         if (result.error) {
            toast({variant: 'destructive', title: 'Error al Actualizar', description: `No se pudo actualizar el cliente: ${result.error}`})
        } else {
            toast({title: 'Éxito', description: `Cliente actualizado correctamente.`})
            setIsClientModalOpen(false);
            setCurrentClient(prev => ({...prev, ...clientData, id: existingClientResult.data.id }));
            setClientForModal(null);
        }
    } else {
        result = await createClientAction({ ...clientData, tienda_id: tiendaId });
        if (result.error) {
            toast({variant: 'destructive', title: 'Error al Crear', description: `No se pudo guardar el cliente: ${result.error}`})
        } else {
            toast({title: 'Éxito', description: `Cliente creado y guardado correctamente.`})
            setIsClientModalOpen(false);
            const newClient = await findClientByDoc(clientData.num_doc, tiendaId || undefined);
            if (newClient.data) {
                setCurrentClient(newClient.data);
            }
            setClientForModal(null);
        }
    }
  }
  
  const handlePaymentMethodToggle = (methodId: string) => {
    setSelectedPayments(prev => {
        const isCurrentlySelected = prev.includes(methodId);
        
        if (isCurrentlySelected) {
            if (prev.length === 1) return prev;
            return prev.filter(m => m !== methodId);
        }
        
        return [...prev, methodId];
    });

    if (selectedPayments.includes(methodId) && selectedPayments.length > 1) {
        setPaymentAmounts(prev => {
            const newAmounts = { ...prev };
            delete newAmounts[methodId];
            return newAmounts;
        });
    }
};


  const handlePaymentAmountChange = (methodId: string, value: string) => {
    setPaymentAmounts(prev => ({
        ...prev,
        [methodId]: value,
    }));
  };


  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const branchId = userData?.role === 'Administrador' ? selectedBranchId : String(userData?.tienda_id || '');
    if (!correlative || !serie || !seriePrefix || !branchId) {
        toast({ variant: "destructive", title: "Error", description: "El correlativo o la tienda no se han cargado. Por favor, seleccione una tienda o recargue la página." });
        return;
    }
    if (!isGenericClient && !areClientDetailsComplete) {
       toast({ variant: "destructive", title: "Datos Incompletos", description: "Faltan datos del cliente (Dirección/Ubigeo). Por favor, complételos antes de emitir." });
       return;
    }

    setIsLoading(true);

    const [sunatConfigResult, latestIdResult] = await Promise.all([
      getSunatConfig(),
      getLatestErrorLogId()
    ]);
    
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

    const finalPayments = selectedPayments.map(method => {
        let amountToRegister = parseFloat(paymentAmounts[method] || '0');
        if (totalPaid > total && method === 'Efectivo') {
            const overpayment = totalPaid - total;
            amountToRegister -= overpayment;
        }
        return {
            monto: Math.max(0, amountToRegister),
            metodo_pago: method,
        };
    }).filter(p => p.monto > 0);
    
    if (selectedPayments.length === 1 && totalPaid > total) {
        finalPayments[0].monto = total;
    }

    const fullSerie = `${seriePrefix}${serie}`;
    const formattedDate = date ? formatInTimeZone(date, 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX") : formatInTimeZone(new Date(), 'America/Lima', "yyyy-MM-dd'T'HH:mm:ssXXX");
    const currentCorrelative = String(correlative).padStart(8, '0');
    const documentNumber = `${fullSerie}-${currentCorrelative}`;
    
    const invoiceData = {
      ublVersion: "2.1", tipoOperacion: "0101", tipoDoc: tipoDocCod, serie: fullSerie, correlativo: currentCorrelative, fechaEmision: formattedDate, fecVencimiento: formattedDate,
      formaPago: { moneda: "PEN", tipo: "Contado" }, tipoMoneda: "PEN",
      client: { 
        tipoDoc: clientDocType, 
        numDoc: currentClient.num_doc, 
        rznSocial: currentClient.name, 
        address: { 
          direccion: currentClient.address,
          ubigeo: currentClient.ubigeo
        }, 
        email: '' 
      },
      company: { 
          ruc: sunatConfig.ruc,
          razonSocial: sunatConfig.razon_social,
          nombreComercial: companyData.name,
          address: {
              direccion: companyData.direccion,
              provincia: companyData.province,
              departamento: companyData.department,
              distrito: companyData.district,
              ubigeo: companyData.razon_social,
          }
      },
      tienda_id: Number(branchId),
      mtoOperGravadas, mtoOperExoneradas, mtoOperInafectas, mtoIGV, valorVenta: mtoOperGravadas + mtoOperExoneradas + mtoOperInafectas, subTotal: total, mtoImpVenta: total,
      details: items.map(item => {
        const isGravado = item.igv_type.startsWith('Gravado');
        const mtoValorUnitario = item.unitPrice;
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
            unidad: item.unitCode || 'NIU', 
            descripcion: item.description, 
            cantidad: item.quantity, 
            mtoValorUnitario, 
            mtoValorVenta, 
            mtoBaseIgv: isGravado ? mtoValorVenta : 0, 
            porcentajeIgv: isGravado ? 18 : 0, 
            igv: lineIgv, 
            tipAfeIgv, 
            totalImpuestos: lineIgv, 
            mtoPrecioUnitario 
        };
      }),
      legends: [{ code: "1000", value: totalInWords }],
      payments: finalPayments,
      config: {
        certificado: sunatConfig.certificate_pem,
        usuario_sol: sunatConfig.sol_user,
        clave_sol: sunatConfig.sol_pass,
        entorno: sunatConfig.environment,
      }
    };

    const API_URL = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
    if (!API_URL) {
        toast({ variant: "destructive", title: "Error de Configuración", description: "La URL del webhook de n8n no está configurada." });
        setIsLoading(false);
        return;
    }
    
    try {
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
        const lastErrorId = latestIdResult.data ?? 0;

        setLastSubmittedInvoice({ serie_correlativo: documentNumber, xml_request_base64: responseData.xml_request_base64 || null, lastErrorId });
        setProcessingStatus('processing');
        setConfirmationData({ documentType: type === 'factura' ? 'Factura' : 'Boleta', documentNumber: documentNumber });
        setIsConfirmationModalOpen(true);
    } catch (error: any) {
       toast({ variant: "destructive", title: "Error de Conexión", description: `No se pudo conectar con el servicio de facturación: ${error.message}` });
    } finally {
        setIsLoading(false);
    }
  };

  const handleCloseConfirmationModal = () => {
    setIsConfirmationModalOpen(false);
    if(processingStatus !== 'processing') handleFullReset();
  };

  const handleRetrySubmit = () => {
    setIsConfirmationModalOpen(false);
    setProcessingStatus('idle');
    setLastSubmittedInvoice(null);
    setConfirmationData(null);
    handleSubmit(new Event('submit') as any);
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

  const isEmissionButtonDisabled = isLoading || processingStatus !== 'idle' || items.length === 0 || !paymentStatus?.isComplete || !areClientDetailsComplete;

  return (
    <>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
        <div className="md:col-span-2 space-y-6">
           <Card>
            <CardHeader>
              <CardTitle>Datos de Emisión</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="date">Fecha de Emisión</Label>
                 <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" variant={"outline"} className={cn("w-full justify-start text-left font-normal",!date && "text-muted-foreground")} disabled={isLoading || processingStatus !== 'idle'}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "dd/MM/yyyy", { locale: es }) : <span>Seleccionar fecha</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={date} onSelect={setDate} initialFocus /></PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Serie y Correlativo</Label>
                <div className="flex gap-2">
                  <Input value={isLoadingCorrelative ? 'Cargando...' : (serie ? `${seriePrefix}${serie}` : '—')} readOnly className="bg-muted/50"/>
                  <Input value={isLoadingCorrelative ? '...' : (correlative ? String(correlative).padStart(8, '0') : '—')} readOnly className="bg-muted/50"/>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <CardTitle>Datos del Cliente</CardTitle>
                    {type === 'boleta' && (
                        <div className="flex items-center space-x-2">
                            <Checkbox 
                                id="generic-client" 
                                checked={isGenericClient}
                                onCheckedChange={(checked) => setIsGenericClient(checked as boolean)}
                                disabled={isLoading || processingStatus !== 'idle'}
                            />
                            <Label htmlFor="generic-client" className="text-sm font-medium">Cliente Varios (Sin Identificar)</Label>
                        </div>
                    )}
                </div>
            </CardHeader>
             <CardContent className="space-y-4">
                 <div className="flex flex-col sm:flex-row items-end gap-2">
                    <div className="space-y-2 w-full sm:flex-grow">
                        <Label htmlFor="client-doc">{isGenericClient ? 'Documento' : (type === 'factura' ? 'RUC Cliente' : 'DNI/RUC')}</Label>
                        <Input id="client-doc" value={currentClient.num_doc || ''} onChange={(e) => setCurrentClient(p => ({...p, num_doc: e.target.value}))} readOnly={isGenericClient} />
                    </div>
                    <div className="space-y-2 w-full sm:flex-grow-[2]">
                       <Label htmlFor="client-name">Razón Social / Nombre</Label>
                       <Input id="client-name" value={currentClient.name || ''} readOnly className="bg-muted/50 flex-1" />
                    </div>
                    <Button type="button" onClick={handleOpenClientModal} disabled={isLoading || isSearchingClient || processingStatus !== 'idle' || isGenericClient} className="h-10 w-full sm:w-auto flex-shrink-0">
                      {isSearchingClient ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                      <span className="ml-2">Buscar/Añadir</span>
                    </Button>
                </div>

                {!isGenericClient && !!currentClient.num_doc && (
                  <div className="w-full">
                     <div className={cn("p-3 rounded-md border text-sm", areClientDetailsComplete ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800')}>
                        <div className="flex items-center gap-2 font-bold">
                            {areClientDetailsComplete ? <CheckCircle className="h-4 w-4 text-green-600" /> : <AlertCircleIcon className="h-4 w-4 text-red-600" />}
                            <span>{areClientDetailsComplete ? "Información de Cliente Completa" : "Datos Incompletos"}</span>
                        </div>
                        {!areClientDetailsComplete && (
                           <p className="text-xs pl-6 mt-1">
                            Faltan datos del cliente (Dirección/Ubigeo). Búsquelo o edítelo para completar la información.
                          </p>
                        )}
                    </div>
                  </div>
                )}
            </CardContent>
          </Card>

          <Card>
              <CardHeader><CardTitle>Detalle del Comprobante</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <Button type="button" variant="outline" className="w-full justify-center" onClick={() => setIsProductModalOpen(true)}>
                  <Search className="mr-2 h-4 w-4" /> Buscar y Añadir Producto
                </Button>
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
          {userData?.role === 'Administrador' && (
            <div className="space-y-2">
              <Label htmlFor="branch-select" className="flex items-center gap-2"><Store className="h-4 w-4"/> Emitir desde Tienda</Label>
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId} required>
                <SelectTrigger id="branch-select" className="w-full">
                  <SelectValue placeholder="Seleccione una tienda..." />
                </SelectTrigger>
                <SelectContent>
                  {allBranches.map(branch => <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <Card>
              <CardHeader>
                <CardTitle>Métodos de Pago</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                  <div>
                      <div className="grid grid-cols-2 gap-2 mt-2">
                          {paymentMethods.map((method) => (
                              <button
                                  key={method.id}
                                  type="button"
                                  onClick={() => handlePaymentMethodToggle(method.id)}
                                  className={cn(
                                      "border rounded-lg p-2 flex flex-col items-center justify-center gap-2 transition-all h-24",
                                      "bg-background hover:bg-muted/50",
                                      selectedPayments.includes(method.id) ? "border-primary border-4 bg-primary/10" : "border-border"
                                  )}
                              >
                                  <div className={cn("relative w-full", (method.id === 'Yape' || method.id === 'Plin') ? 'h-16' : 'h-12')}>
                                      <Image src={method.logo} alt={method.label} layout="fill" objectFit="contain" />
                                  </div>
                                  <span className="text-xs font-semibold">{method.label}</span>
                              </button>
                          ))}
                      </div>
                  </div>
                   <div className="space-y-3">
                      {selectedPayments.map(method => (
                          <div key={method} className="space-y-1">
                              <Label htmlFor={`amount-${method}`}>Monto {method}</Label>
                              <Input
                                  id={`amount-${method}`}
                                  type="number"
                                  step="0.01"
                                  placeholder="0.00"
                                  value={paymentAmounts[method] || ''}
                                  onChange={(e) => handlePaymentAmountChange(method, e.target.value)}
                              />
                          </div>
                      ))}
                  </div>
              </CardContent>
          </Card>

           <Card>
              <CardHeader><CardTitle>Totales</CardTitle></CardHeader>
                <CardContent className="p-6 space-y-2">
                  <div className="flex justify-between text-sm text-muted-foreground"><span>Ope. Gravada:</span><span>S/ {mtoOperGravadas.toFixed(2)}</span></div>
                  <div className="flex justify-between text-sm text-muted-foreground"><span>IGV (18%):</span><span>S/ {mtoIGV.toFixed(2)}</span></div>
                  
                  <div className="border-t my-2"></div>
                  
                  <div className="flex justify-between font-bold text-lg"><span>Importe Total:</span><span>S/ {total.toFixed(2)}</span></div>
                  
                  {items.length > 0 && paymentStatus && (
                     <div className={cn("flex justify-between font-bold p-2 rounded-md text-lg", paymentStatus.color)}>
                        <span className="uppercase">{paymentStatus.label}:</span>
                        <span className="font-mono">{paymentStatus.text}</span>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground text-center pt-2">SON: {totalInWords}</p>
                </CardContent>
            </Card>
          <div className="space-y-2">
            <Button type="submit" className="w-full" size="lg" disabled={isEmissionButtonDisabled}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Procesando...</> : `Emitir ${type === 'factura' ? 'Factura' : 'Boleta'}`}
            </Button>
          </div>
        </div>
      </form>
      <Dialog open={isClientModalOpen} onOpenChange={setIsClientModalOpen}>
        <DialogContent className="sm:max-w-[650px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle>Crear/Editar Cliente</DialogTitle></DialogHeader>
          <ClientForm 
            client={clientForModal} 
            onSave={handleSaveClient} 
            onCancel={() => setIsClientModalOpen(false)} 
          />
        </DialogContent>
      </Dialog>
      <ProductSelectionModal 
        isOpen={isProductModalOpen} 
        onClose={() => setIsProductModalOpen(false)} 
        onProductSelect={handleProductSelect}
        tiendaId={userData?.role === 'Colaborador' ? userData.tienda_id : (selectedBranchId ? Number(selectedBranchId) : undefined)}
      />
      
      {confirmationData && (
        <Dialog open={isConfirmationModalOpen} onOpenChange={(isOpen) => { if (!isOpen) handleCloseConfirmationModal(); setIsConfirmationModalOpen(isOpen);}}>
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
                {processingStatus === 'processing' && <p className="text-muted-foreground">Enviando a SUNAT y esperando respuesta. Esto puede tomar unos segundos...</p>}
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
                <Button onClick={handleFullReset} variant="outline" className="w-full">Finalizar y Crear Otro</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {isTicketModalOpen && lastSubmittedInvoice && (<TicketDialog isOpen={isTicketModalOpen} onClose={() => setIsTicketModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64}/>)}
      {isInvoiceModalOpen && lastSubmittedInvoice && (<InvoiceDialog isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} xmlBase64={lastSubmittedInvoice.xml_request_base64} logoBase64={logoForPrint} />)}
    </>
  );
}
