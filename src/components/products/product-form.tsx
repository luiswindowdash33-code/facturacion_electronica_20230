

'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Separator } from '../ui/separator';
import type { Product } from '@/app/(app)/products/page';
import type { Branch } from '@/app/(app)/empresas/page';
import { Loader2, PackagePlus, UploadCloud, X } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { sunatUnits } from '@/lib/constants';
import { getNextProductCode, uploadProductImage, ProductPayload } from '@/app/app/products/actions';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';


interface ProductFormProps {
    product?: Product | null;
    onSave: (data: ProductPayload, isCreating?: boolean) => Promise<boolean>;
    onCancel: () => void;
    branches: Branch[];
    currentUser: any;
    isCreating: boolean;
    onOpenPackageManager: () => void;
}

const getInitialFormData = (product: Product | null) => {
    if (product) {
        const basePrice = product.price && product.igv_type.startsWith('Gravado') ? (product.price / 1.18).toFixed(4) : String(product.price || '');
        const finalPrice = product.price ? String(product.price) : '';
        
        return {
            code: product.code || '',
            description: product.description || '',
            basePrice: basePrice,
            price: finalPrice,
            costo_unitario: String(product.costo_unitario || ''),
            stock_inicial: '',
            igv_type: product.igv_type || 'Gravado - Operación Onerosa',
            unit_cod: product.unit_cod || 'NIU',
            category: product.category || '',
            tienda_id: String(product.tienda_id || ''),
            url_imagen: product.url_imagen || '',
        };
    }
    return {
        code: '',
        description: '',
        basePrice: '',
        price: '',
        costo_unitario: '',
        stock_inicial: '',
        igv_type: 'Gravado - Operación Onerosa',
        unit_cod: 'NIU',
        category: '',
        tienda_id: '',
        url_imagen: '',
    };
};


export function ProductForm({ product, onSave, onCancel, branches, currentUser, isCreating, onOpenPackageManager }: ProductFormProps) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isProductCreated, setIsProductCreated] = useState(!isCreating);
    const [isLoadingCode, setIsLoadingCode] = useState(isCreating);
    const [isUploading, setIsUploading] = useState(false);
    const [imageFile, setImageFile] = useState<File | null>(null);
    
    const [formData, setFormData] = useState(() => getInitialFormData(product));

     useEffect(() => {
        const initializeCode = async () => {
            if (isCreating) {
                setIsLoadingCode(true);
                try {
                    const result = await getNextProductCode();
                    if (result.error) {
                        toast({ variant: 'destructive', title: 'Error de Código', description: result.error });
                        setFormData(prev => ({ ...prev, code: 'ERROR' }));
                    } else {
                        setFormData(prev => ({ ...prev, code: result.data || '' }));
                    }
                } finally {
                    setIsLoadingCode(false);
                }
            }
        };
        initializeCode();
    }, [isCreating, toast]);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      setImageFile(file);
      // Generate a local preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({...prev, url_imagen: reader.result as string}));
      }
      reader.readAsDataURL(file);
    };

    const handleRemoveImage = () => {
        setImageFile(null);
        setFormData(prev => ({...prev, url_imagen: ''}));
    };


    const handlePriceChange = (value: string, source: 'base' | 'final') => {
        setFormData(prev => {
            const isGravado = prev.igv_type.startsWith('Gravado');
            if (!isGravado) {
                 return {
                    ...prev,
                    basePrice: value,
                    price: value
                };
            }

            const numValue = parseFloat(value);
            if (isNaN(numValue)) {
                return { ...prev, basePrice: '', price: '' };
            }

            if (source === 'base') {
                const finalPrice = (numValue * 1.18).toFixed(2);
                return { ...prev, basePrice: value, price: finalPrice };
            } else { // source === 'final'
                const basePrice = (numValue / 1.18).toFixed(4);
                return { ...prev, basePrice: basePrice, price: value };
            }
        });
    };

    const handleIgvTypeChange = (value: string) => {
        setFormData(prev => {
            const isNowGravado = value.startsWith('Gravado');
            const wasGravado = prev.igv_type.startsWith('Gravado');
            let newPrice = prev.price;
            let newBasePrice = prev.basePrice;

            const basePriceNum = parseFloat(newBasePrice);

            if (!isNaN(basePriceNum)) {
                if (isNowGravado && !wasGravado) { // De no-gravado a gravado
                    newPrice = (basePriceNum * 1.18).toFixed(2);
                } else if (!isNowGravado && wasGravado) { // De gravado a no-gravado
                    newPrice = newBasePrice;
                }
            }

            return {
                ...prev,
                igv_type: value,
                price: newPrice
            };
        });
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };
    
    const handleSelectChange = (id: keyof typeof formData, value: string) => {
        if (id === 'igv_type') {
            handleIgvTypeChange(value);
        } else {
            setFormData(prev => ({ ...prev, [id]: value }));
        }
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        let finalImageUrl = product?.url_imagen || '';

        try {
            // 1. Subir la imagen PRIMERO si hay una nueva.
            if (imageFile) {
                setIsUploading(true);
                const fileReader = new FileReader();
                const fileReadPromise = new Promise<string>((resolve, reject) => {
                    fileReader.onload = () => resolve(fileReader.result as string);
                    fileReader.onerror = reject;
                    fileReader.readAsDataURL(imageFile);
                });

                const fileDataUrl = await fileReadPromise;
                const uploadResult = await uploadProductImage(fileDataUrl, imageFile.name);
                
                if (uploadResult.error) {
                    throw new Error(uploadResult.error);
                }
                finalImageUrl = uploadResult.data!;
                setIsUploading(false);
            } else if (formData.url_imagen === '' && product?.url_imagen) {
                 finalImageUrl = '';
            }

            const finalTiendaId = currentUser?.role === 'Administrador' 
                ? formData.tienda_id 
                : String(currentUser?.tienda_id || '');

            if (!finalTiendaId) {
                toast({ variant: 'destructive', title: 'Error', description: 'La tienda no está asignada.' });
                setIsSubmitting(false);
                return;
            }

            const payload: ProductPayload = {
                code: formData.code,
                description: formData.description,
                price: parseFloat(formData.price) || 0,
                igv_type: formData.igv_type,
                unit_cod: formData.unit_cod,
                category: formData.category || null,
                costo_unitario: formData.costo_unitario ? parseFloat(formData.costo_unitario) : null,
                tienda_id: Number(finalTiendaId),
                url_imagen: finalImageUrl,
                stock_inicial: isCreating ? (formData.stock_inicial ? parseInt(formData.stock_inicial, 10) : 0) : undefined,
            };

            const success = await onSave(payload, isCreating && !isProductCreated);

            if (isCreating && success) {
                setIsProductCreated(true);
                // Reset form for next product
                setFormData(prev => ({
                    ...getInitialFormData(null),
                    tienda_id: prev.tienda_id, // Keep store_id if admin
                    code: 'Cargando...', // Placeholder for new code
                }));
                setImageFile(null);
                
                const result = await getNextProductCode();
                setFormData(prev => ({ ...prev, code: result.data || 'ERROR' }));
            }
        } catch (error: any) {
             toast({ variant: 'destructive', title: 'Error en el proceso', description: error.message });
        } finally {
            setIsSubmitting(false);
            setIsUploading(false);
        }
    };

    return (
        <form onSubmit={handleFormSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 py-4 max-h-[70vh] overflow-y-auto px-1">
                
                {currentUser?.role === 'Administrador' && (
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="tienda_id">Tienda</Label>
                        <Select 
                            value={formData.tienda_id} 
                            onValueChange={(value) => handleSelectChange('tienda_id', value)} 
                            required
                            disabled={!isCreating}
                        >
                            <SelectTrigger id="tienda_id">
                                <SelectValue placeholder="Seleccionar tienda..." />
                            </SelectTrigger>
                            <SelectContent>
                                {branches.map(branch => (
                                    <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}

                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <div className="relative">
                        <Input id="code" value={isLoadingCode ? 'Cargando...' : formData.code} onChange={handleChange} required />
                        {isLoadingCode && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
                    </div>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="category">Categoría</Label>
                    <Input id="category" value={formData.category} onChange={handleChange} />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="description">Descripción</Label>
                    <Input id="description" value={formData.description} onChange={handleChange} required />
                </div>

                <div className="md:col-span-2 space-y-2">
                    <Label>Imagen del Producto</Label>
                    <div className="flex items-center gap-4">
                        <div className="w-24 h-24 rounded-md border border-dashed flex items-center justify-center bg-muted/50 relative">
                            {isUploading ? (
                                <Loader2 className="h-6 w-6 animate-spin"/>
                            ) : formData.url_imagen ? (
                                <>
                                    <Image src={formData.url_imagen} alt="Vista previa" layout="fill" objectFit="cover" className="rounded-md"/>
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full"
                                        onClick={handleRemoveImage}
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                </>
                            ) : (
                                <UploadCloud className="h-6 w-6 text-muted-foreground" />
                            )}
                        </div>
                        <div className="flex-1">
                            <Label 
                                htmlFor="file-upload" 
                                className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted/80 transition-colors"
                            >
                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                    <UploadCloud className="w-8 h-8 mb-2 text-muted-foreground" />
                                    <p className="mb-2 text-sm text-muted-foreground"><span className="font-semibold">Haz clic o arrastra</span> una imagen aquí</p>
                                    <p className="text-xs text-muted-foreground">PNG, JPG (MAX. 800x400px)</p>
                                </div>
                                <Input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleFileChange} disabled={isUploading || isSubmitting}/>
                            </Label>
                        </div>
                    </div>
                </div>
                
                 <div className="space-y-2">
                    <Label htmlFor="unit_cod">Unidad de Medida (SUNAT)</Label> 
                    <Select value={formData.unit_cod} onValueChange={(value) => handleSelectChange('unit_cod', value)}>
                        <SelectTrigger id="unit_cod"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {sunatUnits.map(unit => (
                                <SelectItem key={unit.code} value={unit.code}>
                                    {unit.description} ({unit.code})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="igv_type">Tipo de Afectación IGV</Label>
                    <Select value={formData.igv_type} onValueChange={(value) => handleSelectChange('igv_type', value)}>
                        <SelectTrigger id="igv_type"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Gravado - Operación Onerosa">Gravado</SelectItem>
                            <SelectItem value="Exonerado - Operación Onerosa">Exonerado</SelectItem>
                            <SelectItem value="Inafecto - Operación Onerosa">Inafecto</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <Separator className="md:col-span-2 my-2"/>

                 <div className="space-y-2">
                    <Label htmlFor="basePrice">Precio Base (Sin IGV)</Label>
                    <Input id="basePrice" type="number" step="0.0001" value={formData.basePrice} onChange={(e) => handlePriceChange(e.target.value, 'base')} required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="price">Precio Final (Con IGV)</Label>
                    <Input id="price" type="number" step="0.01" value={formData.price} onChange={(e) => handlePriceChange(e.target.value, 'final')} className="font-bold" />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="costo_unitario">Costo Unitario (sin IGV)</Label>
                    <Input id="costo_unitario" type="number" step="0.01" value={formData.costo_unitario} onChange={handleChange} />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="stock_inicial">Stock Inicial</Label>
                    <Input id="stock_inicial" type="number" value={formData.stock_inicial} onChange={handleChange} disabled={!isCreating}/>
                </div>
                
                {!isProductCreated && (
                    <p className="text-xs text-muted-foreground md:col-span-2">
                        El stock solo se puede definir al crear. Para modificarlo después, use las acciones de "Compra" o "Ajuste" desde el catálogo.
                    </p>
                )}


                 <Separator className="md:col-span-2 my-2"/>

                 <div className="md:col-span-2">
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="w-full">
                                    <Button 
                                        type="button" 
                                        className="w-full bg-blue-600 hover:bg-blue-700 text-white" 
                                        onClick={onOpenPackageManager}
                                        disabled={!isProductCreated}
                                    >
                                        <PackagePlus className="mr-2 h-4 w-4" />
                                        Gestionar Paquetes de Venta (Cajas, Millares, etc.)
                                    </Button>
                                </div>
                            </TooltipTrigger>
                            {!isProductCreated && (
                                <TooltipContent>
                                    <p>Guarde el producto primero para poder añadirle paquetes.</p>
                                </TooltipContent>
                            )}
                        </Tooltip>
                    </TooltipProvider>
                </div>

            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>
                    {isCreating ? "Cerrar" : "Cancelar"}
                </Button>
                <Button type="submit" disabled={isSubmitting || isLoadingCode}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                    {isSubmitting ? "Guardando..." : (isCreating ? "Registrar y Crear Otro" : "Actualizar Producto")}
                </Button>
            </DialogFooter>
        </form>
    );
}
