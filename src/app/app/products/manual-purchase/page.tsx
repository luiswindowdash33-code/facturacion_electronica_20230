
'use client';

import * as React from 'react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, Loader2, Save, Trash2, UploadCloud, X, PackagePlus, ArrowRight, AlertTriangle, Search, FileText, FileMinus, CheckCircle2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import Link from 'next/link';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/app/empresas/sucursales/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getNextProductCode } from '../actions';
import Image from 'next/image';
import { sunatUnits } from '@/lib/constants';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { getProducts } from '../queries';
import type { Product } from '../page';
import { ProductPackagesModal } from '@/components/products/product-packages-modal';
import { Badge } from '@/components/ui/badge';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface CompraDetalleItem {
  id: string; 
  db_id: number | null; 
  codigo_producto: string;
  descripcion: string;
  cantidad: number;
  availableQuantity?: number; // Cantidad original menos devoluciones previas
  costo_unitario_base: number; // V/U (Sin IGV)
  precio_unitario_con_igv: number; // P/U (Con IGV)
  total_linea: number;
  // Datos del producto (derecha)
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
  nc_previas?: string[]; // Lista de series de NC que ya afectaron este item
}

export default function ManualPurchasePage() {
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [docType, setDocType] = useState<'factura' | 'nota-credito'>('factura');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Estados para búsqueda de NC
  const [isSearchingInvoice, setIsSearchingInvoice] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState({ serie: '', correlativo: '' });
  const [affectedInvoice, setAffectedInvoice] = useState<any | null>(null);

  const [headerData, setHeaderData] = useState({
    proveedor_ruc: '',
    proveedor_razon_social: '',
    factura_serie: '',
    factura_correlativo: '',
    fecha_factura: new Date().toISOString().split('T')[0],
    tienda_id: ''
  });

  const [detalleItems, setDetalleItems] = useState<CompraDetalleItem[]>([]);
  
  const [isPackagesModalOpen, setIsPackagesModalOpen] = useState(false);
  const [productForPackageManager, setProductForPackageManager] = useState<Product | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);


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
          // 1. Buscar la cabecera de la compra
          const { data: header, error: headerError } = await supabaseClient
              .from('facturacion_compras')
              .select('*')
              .eq('serie_correlativo', fullSerie)
              .single();

          if (headerError) {
              if (headerError.code === 'PGRST116') throw new Error('No se encontró ninguna factura con ese número.');
              throw headerError;
          }

          // 2. Buscar los items relacionados en los movimientos de inventario
          const { data: movements, error: movementsError } = await supabaseClient
              .from('inventory_movements')
              .select(`
                  id,
                  quantity,
                  costo_unitario_al_momento,
                  product_id,
                  products (
                      id,
                      code,
                      description,
                      unit_cod,
                      igv_type,
                      category,
                      url_imagen
                  )
              `)
              .eq('related_invoice', fullSerie)
              .in('movement_type', ['compra', 'stock_inicial']);

          if (movementsError) throw movementsError;

          if (!movements || movements.length === 0) {
              throw new Error('La factura existe pero no tiene productos registrados en el inventario.');
          }

          // 3. Buscar Notas de Crédito previas que afecten a esta factura para calcular el saldo real disponible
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
          
          // Llenar datos de cabecera automáticamente
          setHeaderData({
              proveedor_ruc: header.proveedor_ruc || '',
              proveedor_razon_social: header.proveedor_razon_social || '',
              factura_serie: invoiceSearch.serie.toUpperCase(),
              factura_correlativo: invoiceSearch.correlativo,
              fecha_factura: new Date().toISOString().split('T')[0], // Hoy para la NC
              tienda_id: String(header.tienda_id || '')
          });

          // 4. Mapear los movimientos a los items de la tabla con lógica de "vivos"
          const items: CompraDetalleItem[] = movements.map(m => {
              const p = m.products as any;
              const p_u = m.costo_unitario_al_momento || 0; // P/U (Con IGV)
              const v_u = p_u / 1.18; // V/U (Base)
              
              // Calcular cantidad ya devuelta en NCs anteriores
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
                  descripcion: p.description,
                  cantidad: available, // Sugerimos devolver lo que queda disponible
                  availableQuantity: available,
                  costo_unitario_base: v_u,
                  precio_unitario_con_igv: p_u,
                  total_linea: available * p_u,
                  code: p.code,
                  category: p.category || '',
                  unit_cod: p.unit_cod || 'NIU',
                  igv_type: p.igv_type || 'Gravado - Operación Onerosa',
                  basePrice: '',
                  price: '',
                  url_imagen: p.url_imagen,
                  new_image_data_url: null,
                  box_units: null,
                  box_price: null,
                  isNew: false,
                  nc_previas: ncRelacionadas as string[]
              };
          });

          setDetalleItems(items);
          toast({ title: 'Factura Encontrada', description: `Se cargaron ${items.length} productos y se calculó el saldo disponible.` });

      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Búsqueda fallida', description: e.message });
      } finally {
          setIsSearchingInvoice(false);
      }
  }

  const handleAddNewRow = async () => {
    const tempId = `temp_${Date.now()}`;
    const { data: nextCode, error } = await getNextProductCode();
    if(error) {
      toast({ variant: 'destructive', title: 'Error', description: 'No se pudo generar un código para el nuevo producto.' });
      return;
    }
    
    setDetalleItems(prev => [...prev, {
      id: tempId,
      db_id: null,
      codigo_producto: nextCode || `P-ERR`,
      descripcion: '',
      cantidad: 1,
      costo_unitario_base: 0,
      precio_unitario_con_igv: 0,
      total_linea: 0,
      code: nextCode || `P-ERR`,
      category: '',
      unit_cod: 'NIU',
      igv_type: 'Gravado - Operación Onerosa',
      basePrice: '',
      price: '',
      url_imagen: null,
      new_image_data_url: null,
      box_units: null,
      box_price: null,
      isNew: true
    }]);
    setSelectedItemId(tempId);
  };
  
  const handleDetalleChange = (id: string, field: keyof CompraDetalleItem, value: any) => {
    setDetalleItems(prev => prev.map(item => {
        if (item.id === id) {
            const updatedItem = { ...item, [field]: value };
            
            // Recalcular montos si cambian cantidad o costos
            if (field === 'cantidad' || field === 'costo_unitario_base') {
                const qty = field === 'cantidad' ? value : item.cantidad;
                const v_u = field === 'costo_unitario_base' ? value : item.costo_unitario_base;
                updatedItem.precio_unitario_con_igv = v_u * 1.18;
                updatedItem.total_linea = qty * updatedItem.precio_unitario_con_igv;
            }
            
            return updatedItem;
        }
        return item;
    }));
  };
  
  const handleRemoveRow = (id: string) => {
    setDetalleItems(prev => prev.filter(item => item.id !== id));
    if(selectedItemId === id) {
        setSelectedItemId(null);
    }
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
        } else { // source === 'final'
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
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if(!selectedItemId) return;
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      handleDetalleChange(selectedItemId, 'new_image_data_url', dataUrl);
      handleDetalleChange(selectedItemId, 'url_imagen', dataUrl);
    }
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    if(!selectedItemId) return;
    handleDetalleChange(selectedItemId, 'new_image_data_url', '');
    handleDetalleChange(selectedItemId, 'url_imagen', null);
  };
  
  const formatCurrency = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined) return 'S/ 0.00';
    return `S/ ${amount.toFixed(2)}`;
  };
  
  const { subtotal, igv, total } = useMemo(() => {
    const sub = detalleItems.reduce((acc, item) => acc + (item.costo_unitario_base * item.cantidad), 0);
    const tax = sub * 0.18;
    const tot = sub + tax;
    return { subtotal: sub, igv: tax, total: tot };
  }, [detalleItems]);

  const handleReset = () => {
    setHeaderData({
        proveedor_ruc: '', proveedor_razon_social: '', factura_serie: '',
        factura_correlativo: '', fecha_factura: new Date().toISOString().split('T')[0],
        tienda_id: currentUser?.role === 'Colaborador' ? String(currentUser.tienda_id) : ''
    });
    setDetalleItems([]);
    setSelectedItemId(null);
    setAffectedInvoice(null);
    setInvoiceSearch({ serie: '', correlativo: '' });
  };

  const handleSavePurchase = async () => {
      toast({ title: 'Simulación', description: 'Cascarón listo. Lógica de guardado suspendida para pruebas de diseño.' });
  };

  const handleOpenPackageManager = () => {
    if (!selectedItem || !selectedItem.db_id) return;
    const fullProduct = allProducts.find(p => p.id === selectedItem.db_id);
    if (fullProduct) {
        setProductForPackageManager(fullProduct);
        setIsPackagesModalOpen(true);
    } else {
        toast({ variant: 'destructive', title: 'Error', description: 'No se encontró el producto completo para gestionar paquetes.' });
    }
  }

  
  const isFormValid = useMemo(() => {
    return (
      headerData.proveedor_ruc &&
      headerData.factura_serie &&
      headerData.factura_correlativo &&
      headerData.tienda_id &&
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
                <BreadcrumbItem>
                <BreadcrumbLink asChild><Link href="/app/dashboard">Dashboard</Link></BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                <BreadcrumbLink asChild><Link href="/app/products">Catálogo de Productos</Link></BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                <BreadcrumbPage>Registro de Compra / NC</BreadcrumbPage>
                </BreadcrumbItem>
            </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-3xl font-bold tracking-tight mt-4">Gestión de Compras (Proveedores)</h1>
            <p className="text-muted-foreground">Registre facturas de sus proveedores o gestione devoluciones mediante notas de crédito.</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            
            {/* Columna Izquierda */}
            <div className="lg:col-span-3 flex flex-col gap-6">
                <Card className={cn(docType === 'nota-credito' && "border-orange-200 shadow-orange-100/50")}>
                    <CardHeader className={cn("flex flex-row items-center justify-between", docType === 'nota-credito' && "bg-orange-50/50")}>
                        <div>
                            <CardTitle>1. Tipo y Datos del Documento</CardTitle>
                            <CardDescription>Seleccione si registrará una nueva factura o una nota de crédito.</CardDescription>
                        </div>
                        <div className="flex bg-muted p-1 rounded-lg">
                            <Button 
                                type="button" 
                                variant={docType === 'factura' ? 'default' : 'ghost'} 
                                size="sm" 
                                onClick={() => { setDocType('factura'); handleReset(); }}
                                className="h-8 text-xs"
                            >
                                <FileText className="mr-2 h-3 w-3" /> Factura
                            </Button>
                            <Button 
                                type="button" 
                                variant={docType === 'nota-credito' ? 'default' : 'ghost'} 
                                size="sm" 
                                onClick={() => { setDocType('nota-credito'); handleReset(); }}
                                className="h-8 text-xs"
                            >
                                <FileMinus className="mr-2 h-3 w-3" /> Nota de Crédito
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        {docType === 'nota-credito' && (
                            <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl mb-4 space-y-3">
                                <Label className="text-orange-800 font-bold flex items-center gap-2">
                                    <Search className="h-4 w-4" /> BUSCAR FACTURA A AFECTAR
                                </Label>
                                <div className="flex gap-2">
                                    <Input 
                                        placeholder="Serie (Ej: F001)" 
                                        className="bg-white border-orange-200 uppercase"
                                        value={invoiceSearch.serie}
                                        onChange={(e) => setInvoiceSearch(p => ({...p, serie: e.target.value}))}
                                    />
                                    <Input 
                                        placeholder="Correlativo" 
                                        className="bg-white border-orange-200"
                                        value={invoiceSearch.correlativo}
                                        onChange={(e) => setInvoiceSearch(p => ({...p, correlativo: e.target.value}))}
                                    />
                                    <Button type="button" onClick={handleSearchAffectedInvoice} disabled={isSearchingInvoice} className="bg-orange-600 hover:bg-orange-700">
                                        {isSearchingInvoice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                    </Button>
                                </div>
                                {affectedInvoice && (
                                    <div className="flex items-center gap-2 text-xs font-bold text-green-700 bg-white p-3 rounded-lg border border-green-200 animate-in fade-in zoom-in duration-300">
                                        <CheckCircle2 className="h-4 w-4" /> FACTURA ENCONTRADA: {affectedInvoice.proveedor_razon_social} | Total: S/ {affectedInvoice.total.toFixed(2)}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div className="space-y-2">
                                <Label htmlFor="proveedor_ruc">RUC del Proveedor</Label>
                                <Input id="proveedor_ruc" value={headerData.proveedor_ruc} onChange={handleHeaderChange} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="proveedor_razon_social">Razón Social</Label>
                                <Input id="proveedor_razon_social" value={headerData.proveedor_razon_social} onChange={handleHeaderChange} />
                            </div>
                            <div className="space-y-2">
                                <Label>Número de Documento</Label>
                                <div className="flex gap-2">
                                    <Input id="factura_serie" placeholder={docType === 'factura' ? 'F001' : 'FF01'} value={headerData.factura_serie} onChange={handleHeaderChange} className="uppercase" />
                                    <Input id="factura_correlativo" placeholder="Correlativo" value={headerData.factura_correlativo} onChange={handleHeaderChange}/>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="fecha_factura">Fecha de Emisión</Label>
                                <Input id="fecha_factura" type="date" value={headerData.fecha_factura} onChange={handleHeaderChange} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="tienda_id">Tienda Destino / Origen</Label>
                            <Select value={headerData.tienda_id} onValueChange={(v) => handleSelectChange('tienda_id', v)} disabled={currentUser?.role === 'Colaborador'}>
                                <SelectTrigger id="tienda_id"><SelectValue placeholder="Seleccione una tienda..." /></SelectTrigger>
                                <SelectContent>
                                    {branches.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>2. Detalle de Productos</CardTitle>
                        <CardDescription>
                            {docType === 'factura' 
                                ? 'Añada los productos que ingresan al stock.' 
                                : 'Ajuste las cantidades a devolver. El sistema muestra saldos reales descontando NC previas.'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <div className="border rounded-md overflow-hidden">
                            <Table>
                                <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-800">
                                    <TableHead className="text-white text-[10px] uppercase font-bold w-[120px]">CÓDIGO</TableHead>
                                    <TableHead className="text-white text-[10px] uppercase font-bold">DESCRIPCIÓN</TableHead>
                                    <TableHead className="w-24 text-center text-white text-[10px] uppercase font-bold">CANT.</TableHead>
                                    <TableHead className="w-28 text-right text-white text-[10px] uppercase font-bold">V/U (BASE)</TableHead>
                                    <TableHead className="w-28 text-right text-white text-[10px] uppercase font-bold">P/U (CON IGV)</TableHead>
                                    <TableHead className="w-28 text-right text-white text-[10px] uppercase font-bold">TOTAL</TableHead>
                                    <TableHead className="w-10 text-center text-white"></TableHead>
                                </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {detalleItems.map(item => (
                                        <TableRow key={item.id} onClick={() => setSelectedItemId(item.id)} className={cn("cursor-pointer", selectedItemId === item.id && "bg-primary/10")}>
                                            <TableCell className="py-2 font-mono text-xs">{item.codigo_producto}</TableCell>
                                            <TableCell className="py-2">
                                                <div className="space-y-1">
                                                    <Input 
                                                        value={item.descripcion} 
                                                        onChange={(e) => handleDetalleChange(item.id, 'descripcion', e.target.value)}
                                                        placeholder="Descripción del producto"
                                                        className="h-10 text-base font-bold"
                                                    />
                                                    {item.nc_previas && item.nc_previas.length > 0 && (
                                                        <p className="text-[9px] text-red-600 font-bold mt-1 uppercase">
                                                            Afectado por: {item.nc_previas.join(', ')}
                                                        </p>
                                                    )}
                                                    {docType === 'nota-credito' && (
                                                        <p className="text-[9px] text-blue-600 font-bold uppercase">Disponible: {item.availableQuantity}</p>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-2">
                                                <Input 
                                                    type="number" 
                                                    value={item.cantidad === 0 ? '' : item.cantidad} 
                                                    onChange={(e) => handleDetalleChange(item.id, 'cantidad', parseFloat(e.target.value) || 0)} 
                                                    className={cn("h-10 text-center text-base font-bold", docType === 'nota-credito' && "border-orange-300 focus-visible:ring-orange-500")} 
                                                />
                                            </TableCell>
                                            <TableCell className="py-2">
                                                <Input 
                                                    type="number" 
                                                    step="0.0001"
                                                    value={item.costo_unitario_base === 0 ? '' : item.costo_unitario_base} 
                                                    onChange={(e) => handleDetalleChange(item.id, 'costo_unitario_base', parseFloat(e.target.value) || 0)} 
                                                    className="h-10 text-right text-base font-mono"
                                                    readOnly={docType === 'nota-credito'}
                                                />
                                            </TableCell>
                                            <TableCell className="py-2 text-right text-xs font-bold text-muted-foreground">S/ {item.precio_unitario_con_igv.toFixed(2)}</TableCell>
                                            <TableCell className="py-2 text-right font-black text-sm font-mono">S/ {item.total_linea.toFixed(2)}</TableCell>
                                            <TableCell className="py-2"><Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleRemoveRow(item.id);}} className="h-8 w-8"><Trash2 className="h-4 w-4 text-destructive"/></Button></TableCell>
                                        </TableRow>
                                    ))}
                                    {detalleItems.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="h-24 text-center text-muted-foreground italic">
                                                No hay productos en el detalle.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                         </div>
                        {docType === 'factura' && (
                            <Button variant="outline" onClick={handleAddNewRow} className="mt-4 w-full border-dashed">
                                <PlusCircle className="mr-2 h-4 w-4" /> Añadir Producto
                            </Button>
                        )}
                    </CardContent>
                     <CardFooter className="flex flex-col items-end gap-2 bg-muted/50 p-4">
                        <div className="w-full max-w-xs space-y-1 text-xs">
                            <div className="flex justify-between"><span>Base Imponible:</span><span className="font-mono">{formatCurrency(subtotal)}</span></div>
                            <div className="flex justify-between"><span>IGV (18%):</span><span className="font-mono">{formatCurrency(igv)}</span></div>
                            <div className="flex justify-between font-black text-sm border-t pt-1 mt-1 border-slate-300">
                                <span>TOTAL {docType === 'factura' ? 'COMPRA' : 'NC'}:</span>
                                <span className={cn("font-mono", docType === 'nota-credito' && "text-red-600")}>
                                    {docType === 'nota-credito' && '-'}{formatCurrency(total)}
                                </span>
                            </div>
                        </div>
                    </CardFooter>
                </Card>
            </div>

            {/* Columna Derecha */}
            <div className="lg:col-span-2">
                <Card className={cn("sticky top-4 transition-all duration-300", docType === 'nota-credito' && "opacity-50 grayscale pointer-events-none")}>
                    <CardHeader>
                        <CardTitle>3. Configuración de Venta</CardTitle>
                        <CardDescription>
                            {docType === 'nota-credito' 
                                ? 'No disponible para Notas de Crédito.' 
                                : 'Configure cómo se venderá este producto en su catálogo.'}
                        </CardDescription>
                    </CardHeader>
                    {selectedItem && docType === 'factura' ? (
                        <>
                        <CardContent className="space-y-4">
                             <div className="space-y-2">
                                <Label>Producto Seleccionado</Label>
                                <Input value={selectedItem.descripcion} readOnly className="bg-muted/50 font-bold" />
                            </div>
                             <div className="space-y-2">
                                <Label>Código</Label>
                                <Input value={selectedItem.code} onChange={(e) => handleDetalleChange(selectedItemId!, 'code', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                               <div className="space-y-2">
                                    <Label>Unidad Medida</Label> 
                                    <Select value={selectedItem.unit_cod} onValueChange={(value) => handleDetalleChange(selectedItemId!, 'unit_cod', value)}>
                                        <SelectTrigger><SelectValue placeholder="Elegir..." /></SelectTrigger>
                                        <SelectContent>
                                            {sunatUnits.map(u => (
                                                <SelectItem key={u.code} value={u.code}>
                                                    <span className="font-bold">{u.code}</span> - {u.description}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Categoría</Label>
                                    <Input value={selectedItem.category} onChange={(e) => handleDetalleChange(selectedItemId!, 'category', e.target.value)} />
                                </div>
                            </div>
                             <div className="space-y-2">
                                <Label>Afectación IGV</Label>
                                <Select value={selectedItem.igv_type} onValueChange={handleIgvTypeChange}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Gravado - Operación Onerosa">Gravado</SelectItem>
                                        <SelectItem value="Exonerado - Operación Onerosa">Exonerado</SelectItem>
                                        <SelectItem value="Inafecto - Operación Onerosa">Inafecto</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <Separator />
                             <div className="grid grid-cols-2 gap-4">
                               <div className="space-y-2">
                                    <Label>P. Venta (Base)</Label>
                                    <Input type="number" value={selectedItem.basePrice} onChange={(e) => handlePriceChange(e.target.value, 'base')} />
                                </div>
                                <div className="space-y-2">
                                    <Label>P. Venta (Final)</Label>
                                    <Input type="number" value={selectedItem.price} onChange={(e) => handlePriceChange(e.target.value, 'final')} className="font-bold border-primary"/>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Imagen</Label>
                                 {selectedItem.url_imagen ? (
                                    <div className="relative w-full h-32 rounded-lg overflow-hidden border">
                                        <Image src={selectedItem.url_imagen} alt="Vista previa" layout="fill" objectFit="cover" />
                                        <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 rounded-full" onClick={handleRemoveImage}><X className="h-4 w-4" /></Button>
                                    </div>
                                ) : (
                                    <Label htmlFor="file-upload" className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted/80">
                                        <div className="text-center p-4"><UploadCloud className="w-6 h-6 mx-auto mb-1 text-gray-400" /><p className="text-[10px] text-muted-foreground uppercase font-bold">Subir Imagen</p></div>
                                        <Input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleFileChange}/>
                                    </Label>
                                )}
                            </div>
                             <Separator className="my-2"/>
                            <div className="md:col-span-2">
                                <Button 
                                    type="button" 
                                    className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-10" 
                                    onClick={handleOpenPackageManager}
                                    disabled={selectedItem.isNew}
                                >
                                    <PackagePlus className="mr-2 h-4 w-4" /> GESTIONAR PAQUETES
                                </Button>
                            </div>
                        </CardContent>
                        </>
                    ) : (
                        <CardContent className="h-96 flex flex-col items-center justify-center text-center text-muted-foreground p-8">
                            <ArrowRight className="h-10 w-10 mb-4 opacity-20" />
                            <p className="font-bold uppercase text-[10px] tracking-widest">
                                {docType === 'nota-credito' ? 'MODO DEVOLUCIÓN ACTIVO' : 'SELECCIONE UN PRODUCTO'}
                            </p>
                            <p className="text-[11px] mt-2">
                                {docType === 'nota-credito' 
                                    ? 'En una NC no se pueden editar los precios de venta ni imágenes.' 
                                    : 'Haga clic en una fila del detalle para configurar su venta.'}
                            </p>
                        </CardContent>
                    )}
                </Card>
            </div>
        </div>

        <div className="mt-6 flex justify-end">
             {!isFormValid && (
                <div className="flex-1 flex items-center gap-2 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                    <p className="text-sm font-semibold">Faltan datos obligatorios para registrar el documento.</p>
                </div>
            )}
            <Button size="lg" onClick={handleSavePurchase} disabled={!isFormValid || isSubmitting} className={cn(docType === 'nota-credito' ? "bg-orange-600 hover:bg-orange-700 shadow-orange-200" : "bg-primary")}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                {docType === 'factura' ? 'Guardar Compra Completa' : 'Emitir Nota de Crédito'}
            </Button>
        </div>
    </div>
    {productForPackageManager && (
        <ProductPackagesModal
            isOpen={isPackagesModalOpen}
            onClose={() => setIsPackagesModalOpen(false)}
            product={productForPackageManager}
            onPackagesUpdate={async () => {
                const result = await getProducts();
                if(result.data) setAllProducts(result.data as Product[]);
            }}
        />
    )}
    </>
  );
}
