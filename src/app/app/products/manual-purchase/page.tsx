
'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, Loader2, Save, Trash2, PackagePlus, ArrowRight, AlertTriangle, Search, FileText, FileMinus, CheckCircle2, Coins } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import Link from 'next/link';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/app/empresas/sucursales/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getNextProductCode, bulkUpsertProducts } from '../actions';
import { sunatUnits } from '@/lib/constants';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { getProducts } from '../queries';
import type { Product } from '../page';
import { ProductPackagesModal } from '@/components/products/product-packages-modal';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface CompraDetalleItem {
  id: string; 
  db_id: number | null; 
  codigo_producto: string; 
  default_new_code: string; 
  descripcion: string;
  cantidad: number;
  availableQuantity?: number; 
  costo_unitario_base: number; 
  precio_unitario_con_igv: number; 
  total_linea: number;
  code: string; 
  category: string;
  unit_cod: string;
  igv_type: string;
  basePrice: string; 
  price: string;     
  url_imagen: string | null;
  new_image_data_url: string | null;
  box_units: number | null;
  box_price: number | null;
  isNew: boolean;
  isLocked: boolean;
  nc_previas?: string[]; 
}

export default function ManualPurchasePage() {
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [docType, setDocType] = useState<'factura' | 'nota-credito'>('factura');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [isSearchingInvoice, setIsSearchingInvoice] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState({ serie: '', correlativo: '' });
  const [affectedInvoice, setAffectedInvoice] = useState<any | null>(null);

  const [headerData, setHeaderData] = useState({
    proveedor_ruc: '',
    proveedor_razon_social: '',
    factura_serie: '',
    factura_correlativo: '',
    fecha_factura: new Date().toISOString().split('T')[0],
    tienda_id: '',
    moneda: 'PEN',
    tipo_cambio: '1.000'
  });

  const [detalleItems, setDetalleItems] = useState<CompraDetalleItem[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isPackagesModalOpen, setIsPackagesModalOpen] = useState(false);
  const [productForPackageManager, setProductForPackageManager] = useState<Product | null>(null);

  useEffect(() => {
    async function loadInitialData() {
        setIsLoading(true);
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            const user = JSON.parse(storedUser);
            setCurrentUser(user);
            if (user.role === 'Colaborador' && user.tienda_id) {
                setHeaderData(prev => ({ ...prev, tienda_id: user.tienda_id.toString() }));
            }
        }
        
        try {
            const [branchesResult, productsResult] = await Promise.all([
                supabaseClient.from('empresas').select('*'),
                getProducts()
            ]);

            if (branchesResult.error) throw new Error('No se pudieron cargar las tiendas.');
            if (productsResult.error) throw new Error('No se pudieron cargar los productos.');

            setBranches(branchesResult.data || []);
            setAllProducts((productsResult.data as Product[]) || []);

        } catch(e: any) {
            toast({ variant: 'destructive', title: 'Error de Carga', description: e.message });
        } finally {
            setIsLoading(false);
        }
    }
    loadInitialData();
  }, [toast]);
  
  const handleHeaderChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { id, value } = e.target;
    setHeaderData(prev => ({ ...prev, [id]: value }));
  };
  
  const handleSelectChange = (id: string, value: string) => {
     setHeaderData(prev => ({ ...prev, [id]: value }));
  };

  const handleSearchAffectedInvoice = async () => {
      if (!invoiceSearch.serie || !invoiceSearch.correlativo) {
          toast({ variant: 'destructive', title: 'Error', description: 'Ingrese serie y correlativo para buscar.' });
          return;
      }
      setIsSearchingInvoice(true);
      setAffectedInvoice(null);
      setDetalleItems([]);

      const fullSerie = `${invoiceSearch.serie.toUpperCase()}-${invoiceSearch.correlativo}`;

      try {
          const { data: header, error: headerError } = await supabaseClient
              .from('facturacion_compras')
              .select('*')
              .eq('serie_correlativo', fullSerie)
              .single();

          if (headerError) {
              if (headerError.code === 'PGRST116') throw new Error('No se encontró ninguna factura con ese número.');
              throw headerError;
          }

          const { data: movements, error: movementsError } = await supabaseClient
              .from('inventory_movements')
              .select(`
                  id, quantity, costo_unitario_al_momento, product_id,
                  products ( id, code, description, unit_cod, igv_type, category, url_imagen, price, box_units, box_price )
              `)
              .eq('related_invoice', fullSerie)
              .in('movement_type', ['compra', 'stock_inicial']);

          if (movementsError) throw movementsError;
          if (!movements || movements.length === 0) throw new Error('Sin productos registrados.');

          const { data: previousNCs } = await supabaseClient
              .from('facturacion_compras')
              .select('serie_correlativo')
              .eq('doc_afectado', fullSerie);

          let ncMovements: any[] = [];
          if (previousNCs && previousNCs.length > 0) {
              const ncSerials = previousNCs.map(nc => nc.serie_correlativo);
              const { data: ncm } = await supabaseClient
                  .from('inventory_movements')
                  .select('quantity, product_id, related_invoice')
                  .in('related_invoice', ncSerials);
              if (ncm) ncMovements = ncm;
          }

          setAffectedInvoice(header);
          setHeaderData({
              proveedor_ruc: header.proveedor_ruc || '',
              proveedor_razon_social: header.proveedor_razon_social || '',
              factura_serie: invoiceSearch.serie.toUpperCase(),
              factura_correlativo: invoiceSearch.correlativo,
              fecha_factura: new Date().toISOString().split('T')[0],
              tienda_id: String(header.tienda_id || ''),
              moneda: header.moneda || 'PEN',
              tipo_cambio: String(header.tipo_cambio || '1.000')
          });

          const items: CompraDetalleItem[] = movements.map(m => {
              const p = m.products as any;
              const p_u = m.costo_unitario_al_momento || 0; 
              const v_u = p_u / 1.18; 
              
              const itemsDevueltos = ncMovements
                .filter(nm => nm.product_id === m.product_id)
                .reduce((acc, nm) => acc + Math.abs(nm.quantity), 0);
              
              const ncRelacionadas = [...new Set(ncMovements
                .filter(nm => nm.product_id === m.product_id)
                .map(nm => nm.related_invoice))];

              const available = m.quantity - itemsDevueltos;

              return {
                  id: `db_${m.id}`,
                  db_id: p.id,
                  codigo_producto: p.code,
                  default_new_code: p.code,
                  descripcion: p.description,
                  cantidad: available, 
                  availableQuantity: available,
                  costo_unitario_base: v_u,
                  precio_unitario_con_igv: p_u,
                  total_linea: available * p_u,
                  code: p.code,
                  category: p.category || '',
                  unit_cod: p.unit_cod || 'NIU',
                  igv_type: p.igv_type || 'Gravado - Operación Onerosa',
                  basePrice: p.igv_type.startsWith('Gravado') ? (p.price / 1.18).toFixed(4) : String(p.price),
                  price: String(p.price),
                  url_imagen: p.url_imagen,
                  new_image_data_url: null,
                  box_units: p.box_units,
                  box_price: p.box_price,
                  isNew: false,
                  isLocked: true,
                  nc_previas: ncRelacionadas as string[]
              };
          });

          setDetalleItems(items);
          toast({ title: 'Factura Encontrada', description: `Se cargaron ${items.length} productos.` });

      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Búsqueda fallida', description: e.message });
      } finally {
          setIsSearchingInvoice(false);
      }
  }

  const handleAddNewRow = async () => {
    const tempId = `temp_${Date.now()}`;
    
    const { data: nextCodeResult } = await getNextProductCode();
    let nextCode = nextCodeResult || 'P001';

    const pCodesInTable = detalleItems
        .map(i => i.codigo_producto)
        .filter(c => c.startsWith('P'))
        .map(c => parseInt(c.replace('P', ''), 10));
    
    const lastNumInTable = pCodesInTable.length > 0 ? Math.max(...pCodesInTable) : parseInt(nextCode.replace('P', ''), 10) - 1;
    const finalCode = `P${String(lastNumInTable + 1).padStart(3, '0')}`;
    
    setDetalleItems(prev => [...prev, {
      id: tempId,
      db_id: null,
      codigo_producto: finalCode,
      default_new_code: finalCode,
      descripcion: '',
      cantidad: 1,
      costo_unitario_base: 0,
      precio_unitario_con_igv: 0,
      total_linea: 0,
      code: finalCode,
      category: '',
      unit_cod: 'NIU',
      igv_type: 'Gravado - Operación Onerosa',
      basePrice: '',
      price: '',
      url_imagen: null,
      new_image_data_url: null,
      box_units: null,
      box_price: null,
      isNew: true,
      isLocked: false
    }]);
    setSelectedItemId(tempId);
  };
  
  const handleDetalleChange = (id: string, field: keyof CompraDetalleItem, value: any) => {
    setDetalleItems(prev => prev.map(item => {
        if (item.id === id) {
            const updatedItem = { ...item, [field]: value };
            
            if (field === 'code') updatedItem.codigo_producto = value;
            if (field === 'codigo_producto') updatedItem.code = value;

            if (field === 'cantidad' || field === 'costo_unitario_base') {
                const qty = field === 'cantidad' ? (value === '' ? 0 : value) : item.cantidad;
                const v_u = field === 'costo_unitario_base' ? (value === '' ? 0 : value) : item.costo_unitario_base;
                updatedItem.precio_unitario_con_igv = v_u * 1.18;
                updatedItem.total_linea = qty * updatedItem.precio_unitario_con_igv;
            }
            
            return updatedItem;
        }
        return item;
    }));
  };

  const handleProductSelectionFromList = (itemId: string, productName: string) => {
    const existing = allProducts.find(p => p.description === productName);
    
    setDetalleItems(prev => prev.map(item => {
        if (item.id === itemId) {
            if (item.isLocked && !existing) {
                return { ...item, descripcion: productName };
            }

            if (existing) {
                return {
                    ...item,
                    db_id: existing.id,
                    codigo_producto: existing.code,
                    code: existing.code,
                    descripcion: existing.description,
                    category: existing.category || '',
                    unit_cod: existing.unit_cod || 'NIU',
                    igv_type: existing.igv_type || 'Gravado - Operación Onerosa',
                    url_imagen: existing.url_imagen,
                    box_units: existing.box_units,
                    box_price: existing.box_price,
                    basePrice: existing.igv_type.startsWith('Gravado') ? (existing.price / 1.18).toFixed(4) : String(existing.price),
                    price: String(existing.price),
                    isNew: false
                };
            } else {
                return {
                    ...item,
                    db_id: null,
                    descripcion: productName,
                    codigo_producto: item.default_new_code,
                    code: item.default_new_code,
                    isNew: true
                };
            }
        }
        return item;
    }));
  };
  
  const handleRemoveRow = (id: string) => {
    setDetalleItems(prev => prev.filter(item => item.id !== id));
    if(selectedItemId === id) setSelectedItemId(null);
  };

  const selectedItem = useMemo(() => {
    return detalleItems.find(item => item.id === selectedItemId);
  }, [selectedItemId, detalleItems]);

  const handlePriceChange = (value: string, source: 'base' | 'final') => {
    if (!selectedItemId) return;
    const item = detalleItems.find(i => i.id === selectedItemId);
    if (!item) return;

    const isGravado = item.igv_type.startsWith('Gravado');
    const numValue = parseFloat(value);
    
    let newBasePrice = item.basePrice;
    let newPrice = item.price;

    if (isNaN(numValue)) {
        newBasePrice = '';
        newPrice = '';
    } else {
        if (!isGravado) {
            newBasePrice = value;
            newPrice = value;
        } else if (source === 'base') {
            newBasePrice = value;
            newPrice = (numValue * 1.18).toFixed(2);
        } else { 
            newPrice = value;
            newBasePrice = (numValue / 1.18).toFixed(4);
        }
    }
    
    handleDetalleChange(selectedItemId, 'basePrice', newBasePrice);
    handleDetalleChange(selectedItemId, 'price', newPrice);
  };

  const handleIgvTypeChange = (value: string) => {
      if (!selectedItemId) return;
      handleDetalleChange(selectedItemId, 'igv_type', value);
      
      const item = detalleItems.find(i => i.id === selectedItemId);
      if(item && item.basePrice) {
          const isNowGravado = value.startsWith('Gravado');
          const basePriceNum = parseFloat(item.basePrice);
          if(!isNaN(basePriceNum)){
             const newPrice = isNowGravado ? (basePriceNum * 1.18).toFixed(2) : item.basePrice;
             handleDetalleChange(selectedItemId, 'price', newPrice);
          }
      }
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return '0.00';
    return `${amount.toFixed(2)}`;
  };
  
  const { subtotal, igv, total } = useMemo(() => {
    const sub = detalleItems.reduce((acc, item) => acc + (item.costo_unitario_base * item.cantidad), 0);
    const tax = sub * 0.18;
    const tot = sub + tax;
    return { subtotal: sub, igv: tax, total: tot };
  }, [detalleItems]);

  const handleSavePurchase = async () => {
    if (!isFormValid) return;

    setIsSubmitting(true);
    const fullSerieCorrelativo = `${headerData.factura_serie.toUpperCase()}-${headerData.factura_correlativo}`;

    const compraHeader = {
        factura_serie_correlativo: fullSerieCorrelativo,
        proveedor_ruc: headerData.proveedor_ruc,
        proveedor_razon_social: headerData.proveedor_razon_social,
        fecha_factura: headerData.fecha_factura,
        subtotal: subtotal,
        igv: igv,
        total: total,
        tienda_id: Number(headerData.tienda_id),
        tipo_doc: docType === 'factura' ? '01' : '07',
        moneda: headerData.moneda,
        tipo_cambio: parseFloat(headerData.tipo_cambio) || 1,
        doc_afectado: docType === 'nota-credito' ? `${affectedInvoice?.serie_correlativo}` : null
    };

    const compraDetalle = detalleItems.map(item => ({
        factura_serie_correlativo: fullSerieCorrelativo,
        tienda_id: Number(headerData.tienda_id),
        descripcion: item.descripcion,
        codigo: item.code,
        stock: item.cantidad,
        costo_unitario: item.precio_unitario_con_igv,
        precio_venta: parseFloat(item.price) || 0,
        tipo_afectacion_igv: item.igv_type,
        categoria: item.category,
        unidades_2: item.box_units,
        precio_2: item.box_price,
        unidad_medida: item.unit_cod
    }));

    try {
        const result = await bulkUpsertProducts([compraHeader], compraDetalle);
        
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Guardar', description: result.error });
        } else {
            const errors = result.data?.filter(r => r.status === 'ERROR');
            if (errors && errors.length > 0) {
                toast({ variant: 'destructive', title: 'Carga con errores parciales', description: 'Revise los registros guardados.' });
            } else {
                toast({ title: 'Éxito', description: 'Documento registrado correctamente.' });
                setHeaderData({
                    proveedor_ruc: '',
                    proveedor_razon_social: '',
                    factura_serie: '',
                    factura_correlativo: '',
                    fecha_factura: new Date().toISOString().split('T')[0],
                    tienda_id: currentUser?.role === 'Colaborador' ? String(currentUser.tienda_id) : '',
                    moneda: 'PEN',
                    tipo_cambio: '1.000'
                });
                setDetalleItems([]);
                setSelectedItemId(null);
                setAffectedInvoice(null);
            }
        }
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error Crítico', description: e.message });
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleOpenPackageManager = () => {
    if (!selectedItem || !selectedItem.db_id) return;
    const fullProduct = allProducts.find(p => p.id === selectedItem.db_id);
    if (fullProduct) {
        setProductForPackageManager(fullProduct);
        setIsPackagesModalOpen(true);
    }
  }

  const isFormValid = useMemo(() => {
    return (
      headerData.proveedor_ruc &&
      headerData.factura_serie &&
      headerData.factura_correlativo &&
      headerData.tienda_id &&
      headerData.tipo_cambio &&
      detalleItems.length > 0 &&
      detalleItems.every(item => item.descripcion && item.cantidad > 0 && item.costo_unitario_base >= 0)
    );
  }, [headerData, detalleItems]);


  return (
    <>
    <div className="flex flex-col gap-6 p-4 md:p-8">
        <header>
            <Breadcrumb>
            <BreadcrumbList>
                <BreadcrumbItem><BreadcrumbLink asChild><Link href="/app/dashboard">Dashboard</Link></BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink asChild><Link href="/app/products">Catálogo</Link></BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Registro de Compra / NC</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-3xl font-bold tracking-tight mt-4">Gestión de Compras (Proveedores)</h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            
            <div className="lg:col-span-3 flex flex-col gap-6">
                <Card className={cn(docType === 'nota-credito' && "border-orange-200 shadow-orange-100/50")}>
                    <CardHeader className={cn("flex flex-row items-center justify-between", docType === 'nota-credito' && "bg-orange-50/50")}>
                        <div><CardTitle>1. Tipo y Datos del Documento</CardTitle></div>
                        <div className="flex bg-muted p-1 rounded-lg">
                            <Button type="button" variant={docType === 'factura' ? 'default' : 'ghost'} size="sm" onClick={() => { setDocType('factura'); setDetalleItems([]); setAffectedInvoice(null); }} className="h-8 text-xs"><FileText className="mr-2 h-3 w-3" /> Factura</Button>
                            <Button type="button" variant={docType === 'nota-credito' ? 'default' : 'ghost'} size="sm" onClick={() => { setDocType('nota-credito'); setDetalleItems([]); setAffectedInvoice(null); }} className="h-8 text-xs"><FileMinus className="mr-2 h-3 w-3" /> Nota de Crédito</Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        {docType === 'nota-credito' && (
                            <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl mb-4 space-y-3">
                                <Label className="text-orange-800 font-bold flex items-center gap-2"><Search className="h-4 w-4" /> BUSCAR FACTURA A AFECTAR</Label>
                                <div className="flex gap-2">
                                    <Input placeholder="Serie (Ej: F001)" className="bg-white border-orange-200 uppercase" value={invoiceSearch.serie} onChange={(e) => setInvoiceSearch(p => ({...p, serie: e.target.value}))}/>
                                    <Input placeholder="Correlativo" className="bg-white border-orange-200" value={invoiceSearch.correlativo} onChange={(e) => setInvoiceSearch(p => ({...p, correlativo: e.target.value}))}/>
                                    <Button type="button" onClick={handleSearchAffectedInvoice} disabled={isSearchingInvoice} className="bg-orange-600 hover:bg-orange-700">{isSearchingInvoice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}</Button>
                                </div>
                                {affectedInvoice && <div className="flex items-center gap-2 text-xs font-bold text-green-700 bg-white p-3 rounded-lg border border-green-200 animate-in fade-in zoom-in duration-300"><CheckCircle2 className="h-4 w-4" /> FACTURA ENCONTRADA: {affectedInvoice.proveedor_razon_social} | Total: {affectedInvoice.total.toFixed(2)}</div>}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="space-y-2 lg:col-span-1"><Label>RUC del Proveedor</Label><Input id="proveedor_ruc" value={headerData.proveedor_ruc} onChange={handleHeaderChange} /></div>
                            <div className="space-y-2 lg:col-span-1"><Label>Razón Social</Label><Input id="proveedor_razon_social" value={headerData.proveedor_razon_social} onChange={handleHeaderChange} /></div>
                            <div className="space-y-2 lg:col-span-1"><Label>Número de Documento</Label><div className="flex gap-2"><Input id="factura_serie" placeholder={docType === 'factura' ? 'F001' : 'FF01'} value={headerData.factura_serie} onChange={handleHeaderChange} className="uppercase" /><Input id="factura_correlativo" placeholder="Correlativo" value={headerData.factura_correlativo} onChange={handleHeaderChange}/></div></div>
                            <div className="space-y-2 lg:col-span-1"><Label>Fecha de Emisión</Label><Input id="fecha_factura" type="date" value={headerData.fecha_factura} onChange={handleHeaderChange} /></div>
                            
                            <div className="space-y-2 lg:col-span-1">
                                <Label>Moneda</Label>
                                <Select value={headerData.moneda} onValueChange={(v) => handleSelectChange('moneda', v)}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PEN">Soles (S/)</SelectItem>
                                        <SelectItem value="USD">Dólares ($)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            {headerData.moneda === 'USD' && (
                                <div className="space-y-2 lg:col-span-1 animate-in fade-in slide-in-from-left-2 duration-300">
                                    <Label className="flex items-center gap-2 text-indigo-600 font-bold"><Coins className="h-4 w-4" /> Tipo de Cambio SBS</Label>
                                    <Input id="tipo_cambio" type="number" step="0.001" value={headerData.tipo_cambio} onChange={handleHeaderChange} className="border-indigo-200 focus-visible:ring-indigo-500" />
                                </div>
                            )}

                            <div className="space-y-2 lg:col-span-2">
                                <Label>Tienda Destino / Origen</Label>
                                <Select value={headerData.tienda_id} onValueChange={(v) => handleSelectChange('tienda_id', v)} disabled={currentUser?.role === 'Colaborador'}>
                                    <SelectTrigger id="tienda_id"><SelectValue placeholder="Seleccione una tienda..." /></SelectTrigger>
                                    <SelectContent>{branches.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader><CardTitle>2. Detalle de Productos</CardTitle></CardHeader>
                    <CardContent>
                         <div className="border rounded-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-800">
                                    <TableHead className="text-white text-[10px] uppercase font-bold w-[75px] text-center px-1">COD</TableHead>
                                    <TableHead className="text-white text-[10px] uppercase font-bold">DESCRIPCIÓN</TableHead>
                                    <TableHead className="w-[60px] text-center text-white text-[10px] uppercase font-bold px-1">CANT.</TableHead>
                                    <TableHead className="w-[85px] text-center text-white text-[10px] uppercase font-bold px-1">V/U</TableHead>
                                    <TableHead className="w-[85px] text-right text-white text-[10px] uppercase font-bold px-1">P/U</TableHead>
                                    <TableHead className="w-[100px] text-right text-white text-[10px] uppercase font-bold px-1">TOTAL</TableHead>
                                    <TableHead className="w-10 text-center text-white"></TableHead>
                                </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {detalleItems.map(item => (
                                        <TableRow key={item.id} onClick={() => setSelectedItemId(item.id)} className={cn("cursor-pointer", selectedItemId === item.id && "bg-primary/10")}>
                                            <TableCell className="py-2 text-center border-r">
                                                <div className="flex flex-col items-center gap-1">
                                                    <span className="font-bold text-sm">{item.codigo_producto}</span>
                                                    <Checkbox 
                                                        checked={item.isLocked} 
                                                        onCheckedChange={(val) => handleDetalleChange(item.id, 'isLocked', !!val)}
                                                        className="h-4 w-4 border-primary"
                                                        title="Bloquear código para este producto"
                                                        onClick={(e) => e.stopPropagation()}
                                                    />
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-2 px-2">
                                                <div className="space-y-1">
                                                    <Input 
                                                        list={`products-list-${item.id}`}
                                                        value={item.descripcion} 
                                                        onChange={(e) => handleProductSelectionFromList(item.id, e.target.value)} 
                                                        placeholder="Nombre del producto..." 
                                                        className="h-10 text-sm font-bold w-full"
                                                    />
                                                    <datalist id={`products-list-${item.id}`}>
                                                        {allProducts.map(p => <option key={p.id} value={p.description} />)}
                                                    </datalist>
                                                    {item.nc_previas && item.nc_previas.length > 0 && <p className="text-[9px] text-red-600 font-bold uppercase">Afectado por: {item.nc_previas.join(', ')}</p>}
                                                    {docType === 'nota-credito' && <p className="text-[9px] text-blue-600 font-bold uppercase">Disponible: {item.availableQuantity}</p>}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-2 px-1"><Input type="number" value={item.cantidad === 0 ? '' : item.cantidad} onChange={(e) => handleDetalleChange(item.id, 'cantidad', e.target.value === '' ? '' : parseFloat(e.target.value))} className="h-10 text-center text-sm font-bold px-1" /></TableCell>
                                            <TableCell className="py-2 px-1"><Input type="number" step="0.0001" value={item.costo_unitario_base === 0 ? '' : item.costo_unitario_base} onChange={(e) => handleDetalleChange(item.id, 'costo_unitario_base', e.target.value === '' ? '' : parseFloat(e.target.value))} className="h-10 text-center text-sm font-bold px-1" readOnly={docType === 'nota-credito'}/></TableCell>
                                            <TableCell className="py-2 px-1 text-right text-sm font-bold text-muted-foreground tabular-nums">{item.precio_unitario_con_igv.toFixed(2)}</TableCell>
                                            <TableCell className="py-2 px-1 text-right font-bold text-sm tabular-nums">{item.total_linea.toFixed(2)}</TableCell>
                                            <TableCell className="py-2"><Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleRemoveRow(item.id);}} className="h-8 w-8"><Trash2 className="h-4 w-4 text-destructive"/></Button></TableCell>
                                        </TableRow>
                                    ))}
                                    {detalleItems.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground italic">No hay productos.</TableCell></TableRow>}
                                </TableBody>
                            </Table>
                         </div>
                        {docType === 'factura' && <Button variant="outline" onClick={handleAddNewRow} className="mt-4 w-full border-dashed"><PlusCircle className="mr-2 h-4 w-4" /> Añadir Producto</Button>}
                    </CardContent>
                     <CardFooter className="flex flex-col items-end gap-2 bg-muted/50 p-4">
                        <div className="w-full max-w-xs space-y-1 text-xs">
                            <div className="flex justify-between"><span>Base Imponible:</span><span className="font-bold">{formatCurrency(subtotal)}</span></div>
                            <div className="flex justify-between"><span>IGV (18%):</span><span className="font-bold">{formatCurrency(igv)}</span></div>
                            <div className="flex justify-between font-black text-sm border-t pt-1 mt-1 border-slate-300">
                                <span>TOTAL {docType === 'factura' ? 'COMPRA' : 'NC'} ({headerData.moneda}):</span>
                                <span className={cn("font-bold", docType === 'nota-credito' && "text-red-600")}>{docType === 'nota-credito' && '-'}{formatCurrency(total)}</span>
                            </div>
                        </div>
                    </CardFooter>
                </Card>
            </div>

            <div className="lg:col-span-1">
                <Card className={cn("sticky top-4 transition-all duration-300 shadow-xl", docType === 'nota-credito' && "opacity-50 grayscale pointer-events-none")}>
                    <CardHeader><CardTitle className="text-lg">3. Venta</CardTitle></CardHeader>
                    {selectedItem && docType === 'factura' ? (
                        <CardContent className="space-y-4">
                             <div className="space-y-1.5"><Label className="text-xs">Seleccionado</Label><Input value={selectedItem.descripcion} readOnly className="bg-muted/50 font-bold h-8 text-xs" /></div>
                             <div className="space-y-1.5"><Label className="text-xs">Código</Label><Input value={selectedItem.code} onChange={(e) => handleDetalleChange(selectedItemId!, 'code', e.target.value)} className="h-8 text-xs" /></div>
                             <div className="space-y-1.5"><Label className="text-xs">Unidad</Label><Select value={selectedItem.unit_cod} onValueChange={(value) => handleDetalleChange(selectedItemId!, 'unit_cod', value)}><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Elegir..." /></SelectTrigger><SelectContent>{sunatUnits.map(u => (<SelectItem key={u.code} value={u.code}><span className="font-bold text-xs">{u.code}</span></SelectItem>))}</SelectContent></Select></div>
                             <div className="space-y-1.5"><Label className="text-xs">Categoría</Label><Input value={selectedItem.category} onChange={(e) => handleDetalleChange(selectedItemId!, 'category', e.target.value)} className="h-8 text-xs" /></div>
                             <div className="space-y-1.5"><Label className="text-xs">Afectación IGV</Label><Select value={selectedItem.igv_type} onValueChange={handleIgvTypeChange}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Gravado - Operación Onerosa">Gravado</SelectItem><SelectItem value="Exonerado - Operación Onerosa">Exonerado</SelectItem><SelectItem value="Inafecto - Operación Onerosa">Inafecto</SelectItem></SelectContent></Select></div>
                            <Separator />
                             <div className="space-y-1.5"><Label className="text-xs">P. Venta (Base)</Label><Input type="number" value={selectedItem.basePrice} onChange={(e) => handlePriceChange(e.target.value, 'base')} className="h-8 text-xs" /></div>
                             <div className="space-y-1.5"><Label className="text-xs">P. Venta (Final)</Label><Input type="number" value={selectedItem.price} onChange={(e) => handlePriceChange(e.target.value, 'final')} className="h-8 text-xs font-bold border-primary"/></div>
                             <Separator className="my-1"/>
                            <Button type="button" className="w-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold h-8" onClick={handleOpenPackageManager} disabled={selectedItem.isNew}><PackagePlus className="mr-1.5 h-3 w-3" /> PAQUETES</Button>
                        </CardContent>
                    ) : (
                        <CardContent className="h-64 flex flex-col items-center justify-center text-center text-muted-foreground p-4">
                            <ArrowRight className="h-8 w-8 mb-2 opacity-20" />
                            <p className="font-bold uppercase text-[9px] tracking-widest">{docType === 'nota-credito' ? 'DEVOLUCIÓN' : 'SELECCIONE'}</p>
                        </CardContent>
                    )}
                </Card>
            </div>
        </div>

        <div className="mt-6 flex justify-end">
             {!isFormValid && <div className="flex-1 flex items-center gap-2 text-amber-600"><AlertTriangle className="h-5 w-5" /><p className="text-sm font-semibold">Faltan datos obligatorios para registrar el documento.</p></div>}
            <Button size="lg" onClick={handleSavePurchase} disabled={!isFormValid || isSubmitting} className={cn(docType === 'nota-credito' ? "bg-orange-600 hover:bg-orange-700 shadow-orange-200" : "bg-primary")}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                {docType === 'factura' ? 'Guardar Compra Completa' : 'Emitir Nota de Crédito'}
            </Button>
        </div>
    </div>
    {productForPackageManager && <ProductPackagesModal isOpen={isPackagesModalOpen} onClose={() => setIsPackagesModalOpen(false)} product={productForPackageManager} onPackagesUpdate={async () => { const result = await getProducts(); if(result.data) setAllProducts(result.data as Product[]); }} />}
    </>
  );
}
