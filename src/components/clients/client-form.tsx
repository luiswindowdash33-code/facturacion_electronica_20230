
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/(app)/clients/page';
import { findClientByDoc, getNextClientCode } from '@/app/(app)/clients/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Search } from 'lucide-react';

interface ClientFormProps {
    client?: Client | null;
    onSave: (data: Partial<Client>) => void;
    onCancel: () => void;
}

export function ClientForm({ client, onSave, onCancel }: ClientFormProps) {
    const { toast } = useToast();
    const [isSearching, setIsSearching] = useState(false);
    const [isLoadingCode, setIsLoadingCode] = useState(false);
    const [formData, setFormData] = useState<Partial<Client>>({
        code: '',
        num_doc: '',
        name: '',
        email: '',
        phone: '',
        address: '',
        ubigeo: '',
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
                    ubigeo: client.ubigeo || '',
                });
            } else {
                setIsLoadingCode(true);
                const { data: nextCode, error } = await getNextClientCode();
                if (error) {
                    toast({ variant: 'destructive', title: 'Error de Código', description: error });
                }
                setFormData({
                    code: nextCode || '',
                    num_doc: '',
                    name: '',
                    email: '',
                    phone: '',
                    address: '',
                    ubigeo: '',
                });
                setIsLoadingCode(false);
            }
        };
        initializeForm();
    }, [client, toast]);


    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSearch = async () => {
        if (!formData.num_doc) {
            toast({ variant: 'destructive', title: 'Error', description: 'Ingrese un número de documento para buscar.' });
            return;
        }
        setIsSearching(true);
        const result = await findClientByDoc(formData.num_doc);
        
        if (result.error || !result.data) {
            toast({ variant: 'destructive', title: 'Error en Búsqueda', description: result.error || 'No se encontró el cliente.' });
        } else {
            setFormData(prev => ({
                ...prev,
                name: result.data.name || '',
                address: result.data.address || '',
                ubigeo: result.data.ubigeo || '',
            }));
            let toastMessage = 'Cliente encontrado y datos cargados.';
            if (result.source === 'api') {
                toastMessage = 'Cliente encontrado vía API.';
            } else if (result.source === 'local') {
                toastMessage = 'Cliente encontrado en la base de datos local.';
            }
            toast({ title: 'Éxito', description: toastMessage });
        }
        setIsSearching(false);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <Input id="code" value={isLoadingCode ? 'Cargando...' : formData.code || ''} readOnly className="bg-muted/50 font-mono" />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="num_doc">Número de Documento</Label>
                    <div className="flex gap-2">
                        <Input id="num_doc" value={formData.num_doc || ''} onChange={handleChange} required />
                        <Button type="button" variant="outline" size="icon" onClick={handleSearch} disabled={isSearching}>
                            {isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}
                        </Button>
                    </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="name">Razón Social o Nombre</Label>
                    <Input id="name" value={formData.name || ''} onChange={handleChange} required />
                </div>
                 <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="address">Dirección</Label>
                    <Input id="address" value={formData.address || ''} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="ubigeo">Ubigeo</Label>
                    <Input id="ubigeo" value={formData.ubigeo || ''} onChange={handleChange} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input id="phone" value={formData.phone || ''} onChange={handleChange} />
                </div>
                 <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="email">Correo Electrónico</Label>
                    <Input id="email" type="email" value={formData.email || ''} onChange={handleChange} />
                </div>
            </div>
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit">Guardar</Button>
            </DialogFooter>
        </form>
    );
}
