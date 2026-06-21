'use client';

import * as React from 'react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, Loader2, Save, Trash2, UploadCloud, X, PackagePlus, ArrowRight, AlertTriangle } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import Link from 'next/link';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/(app)/empresas/sucursales/page';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getNextProductCode, bulkUpsertProducts } from '../actions';
import Image from 'next/image';
import { sunatUnits } from '@/lib/constants';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getProducts } from '../queries';
import type { Product } from '../page';
import { ProductPackagesModal } from '@/components/products/product-packages-modal';


const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface CompraDetalleItem {
  id: string; // ID temporal para el estado
  db_id: number | null; // ID real de la base de datos si el producto existe
  // Datos de la compra (izquierda)
  descripcion: string;
  cantidad: number;
  costo_unitario: number;
  // Datos del producto (derecha)
  code: string;
  category: string;
  unit_cod: string;
  igv_type: string;
  basePrice: string; // Precio de venta sin IGV
  price: string;     // Precio de venta con IGV
  url_imagen: string | null;
  new_image_data_url: string | null;
  box_units: number | null;
  box_price: number | null;
  isNew: boolean;
}

export default function ManualPurchasePage() {
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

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
      descripcion: '',
      cantidad: 1,
      costo_unitario: 0,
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
    setDetalleItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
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
    const sub = detalleItems.reduce((acc, item) => acc + (item.costo_unitario * item.cantidad), 0);
    const tax = sub * 0.18;
    const tot = sub + tax;
    return { subtotal: sub, igv: tax, total: tot };
  }, [detalleItems]);

  const handleSavePurchase = async () => {
      setIsSubmitting(true);

      const facturaCompleta = `${headerData.factura_serie}-${headerData.factura_correlativo}`;
      
      const compraData = {
          ...headerData,
          factura_serie_correlativo: facturaCompleta,
          subtotal,
          igv,
          total
      };
      
      const detalleData = detalleItems.map(item => ({
        factura_serie_correlativo: facturaCompleta,
        codigo: item.code,
        descripcion: item.descripcion,
        stock: item.cantidad,
        costo_unitario: item.costo_unitario,
        precio_venta: parseFloat(item.price),
        tipo_afectacion_igv: item.igv_type,
        categoria: item.category,
        tienda_id: Number(headerData.tienda_id),
        unidades_2: item.box_units,
        precio_2: item.box_price,
        unidad_medida: item.unit_cod,
      }));

      const result = await bulkUpsertProducts([compraData], detalleData);
      
      if(result.error) {
        toast({ variant: 'destructive', title: 'Error en la Carga', description: result.error });
      } else {
        toast({ title: 'Éxito', description: 'La compra ha sido registrada correctamente.' });
        
        const productsResult = await getProducts();
        if(productsResult.data) setAllProducts(productsResult.data as Product[]);

        setHeaderData({
          proveedor_ruc: '', proveedor_razon_social: '', factura_serie: '',
          factura_correlativo: '', fecha_factura: new Date().toISOString().split('T')[0],
          tienda_id: currentUser?.role === 'Colaborador' ? String(currentUser.tienda_id) : ''
        });
        setDetalleItems([]);
        setSelectedItemId(null);
      }
      setIsSubmitting(false);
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
      detalleItems.every(item => item.descripcion && item.cantidad > 0 && item.costo_unitario >= 0 && item.price)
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
                <BreadcrumbPage>Registrar Compra Manual</BreadcrumbPage>
                </BreadcrumbItem>
            </BreadcrumbList>
            </Breadcrumb>
            <h1 className="text-3xl font-bold tracking-tight mt-4">Registro Manual de Compra</h1>
            <p className="text-muted-foreground">Registre una factura de compra y sus productos detallados.</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            
            {/* Columna Izquierda */}
            <div className="lg:col-span-3 flex flex-col gap-6">
                <Card>
                    <CardHeader><CardTitle>1. Datos de la Factura de Compra</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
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
                                    <Input id="factura_serie" placeholder="Serie (F001)" value={headerData.factura_serie} onChange={handleHeaderChange} />
                                    <Input id="factura_correlativo" placeholder="Correlativo" value={headerData.factura_correlativo} onChange={handleHeaderChange}/>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="fecha_factura">Fecha de Emisión</Label>
                                <Input id="fecha_factura" type="date" value={headerData.fecha_factura} onChange={handleHeaderChange} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="tienda_id">Tienda de Destino</Label>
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
                        <CardTitle>2. Detalle de Productos en la Factura</CardTitle>
                        <CardDescription>Añada aquí cada producto que figura en el documento de compra.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <div className="border rounded-md">
                            <Table>
                                <TableHeader>
                                <TableRow>
                                    <TableHead>Descripción</TableHead>
                                    <TableHead className="w-28 text-center">Cantidad</TableHead>
                                    <TableHead className="w-36 text-right">Costo Unitario</TableHead>
                                    <TableHead className="w-12 text-center">Acción</TableHead>
                                </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {detalleItems.map(item => (
                                        <TableRow key={item.id} onClick={() => setSelectedItemId(item.id)} className={cn("cursor-pointer", selectedItemId === item.id && "bg-primary/10")}>
                                            <TableCell><Input value={item.descripcion} onChange={(e) => handleDetalleChange(item.id, 'descripcion', e.target.value)} className="h-8"/></TableCell>
                                            <TableCell><Input type="number" value={item.cantidad} onChange={(e) => handleDetalleChange(item.id, 'cantidad', parseFloat(e.target.value) || 0)} className="h-8 text-center" /></TableCell>
                                            <TableCell><Input type="number" value={item.costo_unitario} onChange={(e) => handleDetalleChange(item.id, 'costo_unitario', parseFloat(e.target.value) || 0)} className="h-8 text-right"/></TableCell>
                                            <TableCell><Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleRemoveRow(item.id);}}><Trash2 className="h-4 w-4 text-destructive"/></Button></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                         </div>
                        <Button variant="outline" onClick={handleAddNewRow} className="mt-4 w-full">
                            <PlusCircle className="mr-2 h-4 w-4" /> Añadir Fila de Producto
                        </Button>
                    </CardContent>
                     <CardFooter className="flex flex-col items-end gap-2 bg-muted/50 p-4">
                        <div className="w-full max-w-xs space-y-1 text-sm">
                            <div className="flex justify-between"><span>Subtotal:</span><span>{formatCurrency(subtotal)}</span></div>
                            <div className="flex justify-between"><span>IGV (18%):</span><span>{formatCurrency(igv)}</span></div>
                            <div className="flex justify-between font-bold text-base"><span>Total Compra:</span><span>{formatCurrency(total)}</span></div>
                        </div>
                    </CardFooter>
                </Card>
            </div>

            {/* Columna Derecha */}
            <div className="lg:col-span-2">
                <Card className="sticky top-4">
                    <CardHeader>
                        <CardTitle>3. Configuración del Producto Seleccionado</CardTitle>
                        <CardDescription>Ajuste los detalles de venta, categoría e imagen del producto seleccionado en la tabla.</CardDescription>
                    </CardHeader>
                    {selectedItem ? (
                        <>
                        <CardContent className="space-y-4">
                             <div className="space-y-2">
                                <Label>Descripción</Label>
                                <Input value={selectedItem.descripcion} readOnly className="bg-muted/50 font-semibold" />
                            </div>
                             <div className="space-y-2">
                                <Label>Código</Label>
                                <Input value={selectedItem.code} onChange={(e) => handleDetalleChange(selectedItemId!, 'code', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                               <div className="space-y-2">
                                    <Label>Unidad Medida (SUNAT)</Label> 
                                    <Select value={selectedItem.unit_cod} onValueChange={(value) => handleDetalleChange(selectedItemId!, 'unit_cod', value)}>
                                        <SelectTrigger><SelectValue placeholder="Seleccionar unidad..." /></SelectTrigger>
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
                                    <Label>Precio Venta Unitario (Base)</Label>
                                    <Input type="number" value={selectedItem.basePrice} onChange={(e) => handlePriceChange(e.target.value, 'base')} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Precio Venta Unitario (Final)</Label>
                                    <Input type="number" value={selectedItem.price} onChange={(e) => handlePriceChange(e.target.value, 'final')} className="font-bold"/>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Imagen del Producto</Label>
                                 {selectedItem.url_imagen ? (
                                    <div className="relative w-40 h-40 mx-auto rounded-lg overflow-hidden border">
                                        <Image src={selectedItem.url_imagen} alt="Vista previa" layout="fill" objectFit="cover" />
                                        <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 rounded-full" onClick={handleRemoveImage}><X className="h-4 w-4" /></Button>
                                    </div>
                                ) : (
                                    <Label htmlFor="file-upload" className="mx-auto flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted/80">
                                        <div className="text-center p-4"><UploadCloud className="w-8 h-8 mx-auto mb-2 text-gray-400" /><p className="text-xs text-muted-foreground">Subir Imagen</p></div>
                                        <Input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleFileChange}/>
                                    </Label>
                                )}
                            </div>
                             <Separator className="my-2"/>
                            <div className="md:col-span-2">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div className="w-full">
                                                <Button 
                                                    type="button" 
                                                    className="w-full bg-blue-600 hover:bg-blue-700 text-white" 
                                                    onClick={handleOpenPackageManager}
                                                    disabled={selectedItem.isNew}
                                                >
                                                    <PackagePlus className="mr-2 h-4 w-4" />
                                                    Gestionar Paquetes de Venta
                                                </Button>
                                            </div>
                                        </TooltipTrigger>
                                        {selectedItem.isNew && (
                                            <TooltipContent>
                                                <p>Guarde la compra primero para poder añadir paquetes a este nuevo producto.</p>
                                            </TooltipContent>
                                        )}
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                        </CardContent>
                        </>
                    ) : (
                        <CardContent className="h-96 flex flex-col items-center justify-center text-center text-muted-foreground">
                            <ArrowRight className="h-10 w-10 mb-4" />
                            <p className="font-semibold">Seleccione un producto</p>
                            <p className="text-sm">Haga clic en una fila de la tabla de la izquierda para configurar sus detalles de venta aquí.</p>
                        </CardContent>
                    )}
                </Card>
            </div>
        </div>

        <div className="mt-6 flex justify-end">
             {!isFormValid && (
                <div className="flex-1 flex items-center gap-2 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                    <p className="text-sm font-semibold">Faltan datos en el encabezado o en los detalles del producto para poder guardar.</p>
                </div>
            )}
            <Button size="lg" onClick={handleSavePurchase} disabled={!isFormValid || isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}
                Guardar Compra Completa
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
