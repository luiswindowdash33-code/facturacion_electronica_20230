'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import type { Branch } from '@/app/(app)/empresas/sucursales/page';
import { Fingerprint, MapPin } from 'lucide-react';
import { Separator } from '../ui/separator';

interface EmpresaFormProps {
    branch?: Branch | null;
    onSave: (data: Partial<Branch>) => void;
    onCancel: () => void;
}

export function EmpresaForm({ branch, onSave, onCancel }: EmpresaFormProps) {
    const [formData, setFormData] = useState<Partial<Branch>>({
        name: '',
        direccion: '',
        district: '',
        province: '',
        department: '',
        phone: '',
        email: '',
        serie_prefijo: '',
        ubigeo: '', // Campo nuevo para la UI
    });

    useEffect(() => {
        if (branch) {
            setFormData({
                name: branch.name || '',
                direccion: branch.direccion || '',
                district: branch.district || '',
                province: branch.province || '',
                department: branch.department || '',
                phone: branch.phone || '',
                email: branch.email || '',
                serie_prefijo: branch.serie_prefijo || '',
                ubigeo: branch.ubigeo || '', // Cargar el ubigeo si existe
            });
        } else {
             setFormData({
                name: '',
                direccion: '',
                district: '',
                province: '',
                department: '',
                phone: '',
                email: '',
                serie_prefijo: '',
                ubigeo: '',
            });
        }
    }, [branch]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        if (id === 'serie_prefijo') {
            setFormData(prev => ({ ...prev, [id]: value.toUpperCase().replace(/[^A-Z0-9]/g, '') }));
        } else {
            setFormData(prev => ({ ...prev, [id]: value }));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="name">Nombre de la Sucursal</Label>
                        <Input id="name" placeholder="Ej: Tienda Principal, Almacén Central" value={formData.name || ''} onChange={handleChange} required />
                    </div>
                </div>
                
                <Separator />

                <div className="space-y-2">
                    <Label htmlFor="direccion">Dirección Fiscal de la Sucursal</Label>
                    <Input id="direccion" value={formData.direccion || ''} onChange={handleChange} required />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="ubigeo" className="flex items-center gap-2"><MapPin className="h-4 w-4" />Código de UBIGEO</Label>
                    <Input id="ubigeo" value={formData.ubigeo || ''} onChange={handleChange} placeholder="Ej: 150101 para Lima" required />
                    <p className="text-xs text-muted-foreground">
                        Este campo es obligatorio para la facturación electrónica. No se guardará en la base de datos.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="district">Distrito</Label>
                        <Input id="district" value={formData.district || ''} onChange={handleChange} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="province">Provincia</Label>
                        <Input id="province" value={formData.province || ''} onChange={handleChange} required />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="department">Departamento</Label>
                        <Input id="department" value={formData.department || ''} onChange={handleChange} required />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="phone">Teléfono de Contacto</Label>
                        <Input id="phone" value={formData.phone || ''} onChange={handleChange} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="email">Correo Electrónico</Label>
                        <Input id="email" type="email" value={formData.email || ''} onChange={handleChange} />
                    </div>
                </div>

                <Separator />
                
                <div className="space-y-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <Label htmlFor="serie_prefijo" className="flex items-center gap-2 font-semibold">
                        <Fingerprint className="h-5 w-5 text-amber-600"/>
                        Prefijo de Sucursal para Series de Documentos
                    </Label>
                    <Input 
                        id="serie_prefijo" 
                        value={formData.serie_prefijo || ''} 
                        onChange={handleChange} 
                        required 
                        maxLength={4}
                        placeholder="Ej: T01, AQP, C..."
                    />
                    <p className="text-xs text-muted-foreground">
                        Este código único identificará a la sucursal en las series de facturas y boletas. Ej: si el prefijo es "T01", la factura podría ser "FT01-123".
                    </p>
                </div>

            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar Cambios</Button>
            </DialogFooter>
        </form>
    );
}
