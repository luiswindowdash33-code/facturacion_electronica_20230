
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/(app)/clients/page';

interface ClientFormProps {
    client?: Client | null;
    onSave: (data: Partial<Client>) => void;
    onCancel: () => void;
}

export function ClientForm({ client, onSave, onCancel }: ClientFormProps) {
    const [formData, setFormData] = useState<Partial<Client>>({
        code: 'RUC',
        num_doc: '',
        name: '',
        email: '',
        phone: '',
        address: '',
    });

    useEffect(() => {
        if (client) {
            setFormData({
                code: client.code || 'RUC',
                num_doc: client.num_doc || '',
                name: client.name || '',
                email: client.email || '',
                phone: client.phone || '',
                address: client.address || '',
            });
        } else {
             setFormData({
                code: 'RUC',
                num_doc: '',
                name: '',
                email: '',
                phone: '',
                address: '',
            });
        }
    }, [client]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSelectChange = (value: string) => {
        setFormData(prev => ({ ...prev, code: value }));
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="space-y-2">
                    <Label htmlFor="code">Tipo de Documento</Label>
                    <Select value={formData.code} onValueChange={handleSelectChange} required>
                        <SelectTrigger id="code-trigger">
                            <SelectValue placeholder="Seleccionar tipo" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="RUC">RUC</SelectItem>
                            <SelectItem value="DNI">DNI</SelectItem>
                            <SelectItem value="Pasaporte">Pasaporte</SelectItem>
                            <SelectItem value="Otros">Otros</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="num_doc">Número de Documento</Label>
                    <Input id="num_doc" value={formData.num_doc} onChange={handleChange} placeholder="Ingrese el número de documento" required />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="name">Razón Social o Nombre</Label>
                    <Input id="name" value={formData.name} onChange={handleChange} placeholder="Ingrese el nombre" required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="email">Correo Electrónico</Label>
                    <Input id="email" type="email" value={formData.email || ''} onChange={handleChange} placeholder="correo@ejemplo.com" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input id="phone" value={formData.phone || ''} onChange={handleChange} placeholder="987654321" />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="address">Dirección</Label>
                    <Input id="address" value={formData.address || ''} onChange={handleChange} placeholder="Av. Principal 123" />
                </div>
            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar</Button>
            </DialogFooter>
        </form>
    );
}
