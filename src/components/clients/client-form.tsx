'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/(app)/clients/page';
import { getNextClientCode } from '@/app/(app)/clients/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

interface ClientFormProps {
    client?: Client | null;
    onSave: (data: Partial<Client>) => void;
    onCancel: () => void;
}

export function ClientForm({ client, onSave, onCancel }: ClientFormProps) {
    const { toast } = useToast();
    const [isLoadingCode, setIsLoadingCode] = useState(false);
    const [formData, setFormData] = useState({
        code: '',
        num_doc: '',
        name: '',
        email: '',
        phone: '',
        address: '',
    });

    useEffect(() => {
        const initializeForm = async () => {
            if (client) {
                setFormData({
                    code: client.code || '',
                    num_doc: client.num_doc || '',
                    name: client.name || '',
                    email: client.email || '',
                    phone: client.phone || '',
                    address: client.address || '',
                });
            } else {
                setIsLoadingCode(true);
                try {
                    const { data: nextCode, error } = await getNextClientCode();
                    if (error) {
                        toast({ variant: 'destructive', title: 'Error de Código', description: error });
                        setFormData(prev => ({ ...prev, code: 'ERROR' }));
                    } else {
                        setFormData(prev => ({...prev, code: nextCode || ''}));
                    }
                } catch (e: any) {
                     toast({ variant: 'destructive', title: 'Error de Código', description: `No se pudo generar el código de cliente: ${e.message}` });
                     setFormData(prev => ({ ...prev, code: 'ERROR' }));
                } finally {
                    setIsLoadingCode(false);
                }
            }
        };
        initializeForm();
    }, [client, toast]);


    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <div className="relative">
                        <Input id="code" value={isLoadingCode ? 'Cargando...' : formData.code} readOnly className="bg-muted/50 font-mono" />
                         {isLoadingCode && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="num_doc">Número de Documento</Label>
                    <Input id="num_doc" value={formData.num_doc} onChange={handleChange} required />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="name">Razón Social o Nombre</Label>
                    <Input id="name" value={formData.name} onChange={handleChange} required />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="address">Dirección</Label>
                    <Input id="address" value={formData.address} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="email">Correo Electrónico</Label>
                    <Input id="email" type="email" value={formData.email} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input id="phone" value={formData.phone} onChange={handleChange} />
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar</Button>
            </DialogFooter>
        </form>
    );
}
