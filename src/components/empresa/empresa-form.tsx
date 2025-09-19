
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import type { Branch } from '@/app/(app)/empresas/page';
import { Fingerprint } from 'lucide-react';
import { Separator } from '../ui/separator';

interface EmpresaFormProps {
    branch?: Branch | null;
    onSave: (data: Partial<Branch>) => void;
    onCancel: () => void;
}

export function EmpresaForm({ branch, onSave, onCancel }: EmpresaFormProps) {
    const [formData, setFormData] = useState<Partial<Branch>>({
        name: '',
        razon_social: '',
        ruc: '',
        direccion: '',
        district: '',
        province: '',
        department: '',
        phone: '',
        email: '',
        serie_prefijo: '',
    });

    useEffect(() => {
        if (branch) {
            setFormData({
                name: branch.name || '',
                razon_social: branch.razon_social || '',
                ruc: branch.ruc || '',
                direccion: branch.direccion || '',
                district: branch.district || '',
                province: branch.province || '',
                department: branch.department || '',
                phone: branch.phone || '',
                email: branch.email || '',
                serie_prefijo: branch.serie_prefijo || '',
            });
        } else {
             setFormData({
                name: '',
                razon_social: '',
                ruc: '',
                direccion: '',
                district: '',
                province: '',
                department: '',
                phone: '',
                email: '',
                serie_prefijo: '',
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
                    <div className="space-y-2">
                        <Label htmlFor="name">Nombre Sucursal</Label>
                        <Input id="name" value={formData.name || ''} onChange={handleChange} required />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="ruc">RUC</Label>
                        <Input id="ruc" value={formData.ruc || ''} onChange={handleChange} required />
                    </div>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="razon_social">Razón Social</Label>
                    <Input id="razon_social" value={formData.razon_social || ''} onChange={handleChange} required />
                </div>
                
                <Separator />

                <div className="space-y-2">
                    <Label htmlFor="direccion">Dirección</Label>
                    <Input id="direccion" value={formData.direccion || ''} onChange={handleChange} required />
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
                        <Label htmlFor="phone">Teléfono</Label>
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
                        Prefijo de Serie para Documentos
                    </Label>
                    <Input 
                        id="serie_prefijo" 
                        value={formData.serie_prefijo || ''} 
                        onChange={handleChange} 
                        required 
                        maxLength={4}
                        placeholder="Ej: F01, B01, FC, BC..."
                    />
                    <p className="text-xs text-muted-foreground">
                        Este código único (2 a 4 letras/números) identificará a esta tienda en las facturas, boletas y notas de crédito. Ejemplo: si el prefijo es "FC", la factura será "FC01-123".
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
