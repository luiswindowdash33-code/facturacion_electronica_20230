
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/(app)/clients/page';
import { getNextClientCode } from '@/app/(app)/clients/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import ubigeoData from '@/lib/ubigeo-peru.json';
import { queryRucDni } from '@/app/api/factiliza/actions';

interface ClientFormProps {
    client?: Partial<Client> | null;
    onSave: (data: Partial<Client>) => void;
    onCancel: () => void;
}

export function ClientForm({ client, onSave, onCancel }: ClientFormProps) {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [isLoadingCode, setIsLoadingCode] = useState(!client);

    const [formData, setFormData] = useState({
        code: '',
        num_doc: '',
        name: '',
        email: '',
        phone: '',
        address: '',
        ubigeo: '',
        departamento: '',
        provincia: '',
        distrito: '',
    });

    const departamentos = useMemo(() => [...new Set(ubigeoData.map(item => item.departamento))].sort(), []);
    const [provincias, setProvincias] = useState<string[]>([]);
    const [distritos, setDistritos] = useState<string[]>([]);
    
    // Efecto #1: Se ejecuta UNA VEZ al montar para cargar datos iniciales.
    useEffect(() => {
        const initializeForm = async () => {
            if (client) {
                // MODO EDICIÓN: Carga los datos del cliente.
                // Esta es la corrección clave: se cargan los datos directamente.
                setFormData({
                    code: client.code || '',
                    num_doc: client.num_doc || '',
                    name: client.name || '',
                    email: client.email || '',
                    phone: client.phone || '',
                    address: client.address || '',
                    ubigeo: client.ubigeo || '', // Carga el ubigeo desde el cliente.
                    // Los desplegables se inicializan vacíos y se llenarán con el otro useEffect.
                    departamento: '', 
                    provincia: '',
                    distrito: '',
                });
                setIsLoadingCode(false);
            } else {
                // MODO CREACIÓN: Obtiene el siguiente código de cliente.
                setIsLoadingCode(true);
                try {
                    const result = await getNextClientCode();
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
        initializeForm();
    }, [client, toast]);

    // Efecto #2: VIGILA el campo 'ubigeo' del estado. Si cambia, actualiza los desplegables.
    // Este efecto se encarga de que la UI (desplegables) refleje el dato (ubigeo).
    useEffect(() => {
        const ubigeoCode = formData.ubigeo;
        if (ubigeoCode && ubigeoCode.length === 6) {
            const match = ubigeoData.find(u => u.ubigeo === ubigeoCode);
            if (match) {
                const newProvincias = [...new Set(ubigeoData.filter(u => u.departamento === match.departamento).map(u => u.provincia))].sort();
                const newDistritos = [...new Set(ubigeoData.filter(u => u.departamento === match.departamento && u.provincia === match.provincia).map(u => u.distrito))].sort();
                
                setProvincias(newProvincias);
                setDistritos(newDistritos);

                setFormData(prev => ({
                    ...prev,
                    departamento: match.departamento,
                    provincia: match.provincia,
                    distrito: match.distrito,
                }));
            }
        } else {
            // Si el ubigeo se borra o es inválido, resetea los desplegables.
            setFormData(prev => ({...prev, departamento: '', provincia: '', distrito: ''}));
        }
    }, [formData.ubigeo]);


    const handleDepartamentoChange = (value: string) => {
        const newProvincias = [...new Set(ubigeoData.filter(u => u.departamento === value).map(u => u.provincia))].sort();
        setProvincias(newProvincias);
        setDistritos([]);
        setFormData(prev => ({ ...prev, departamento: value, provincia: '', distrito: '', ubigeo: '' }));
    };

    const handleProvinciaChange = (value: string) => {
        const newDistritos = [...new Set(ubigeoData.filter(u => u.departamento === formData.departamento && u.provincia === value).map(u => u.distrito))].sort();
        setDistritos(newDistritos);
        setFormData(prev => ({ ...prev, provincia: value, distrito: '', ubigeo: '' }));
    };

    const handleDistritoChange = (value: string) => {
        const match = ubigeoData.find(u => u.departamento === formData.departamento && u.provincia === formData.provincia && u.distrito === value);
        setFormData(prev => ({
            ...prev,
            distrito: value,
            ubigeo: match?.ubigeo || ''
        }));
    };


    const handleSearchDoc = async () => {
        if (!formData.num_doc) return;
        setIsSearching(true);
        try {
             const apiResult = await queryRucDni(formData.num_doc);
             if (apiResult.error || !apiResult.data) {
                toast({ variant: 'destructive', title: 'No Encontrado', description: apiResult.error || 'No se encontró el documento.' });
             } else {
                setFormData(prev => ({
                    ...prev,
                    name: apiResult.data.name || '',
                    address: apiResult.data.address || '',
                    ubigeo: apiResult.data.ubigeo || '',
                }));
                toast({ title: 'Éxito', description: `Cliente encontrado en el servicio externo.` });
             }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error de Búsqueda', description: e.message });
        } finally {
            setIsSearching(false);
        }
    };
    
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        const { departamento, provincia, distrito, ...dataToSave } = formData;
        await onSave(dataToSave);
        setIsLoading(false);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 py-4 max-h-[70vh] overflow-y-auto px-1">
                <div className="space-y-2">
                    <Label htmlFor="code">Código</Label>
                    <div className="relative">
                        <Input id="code" value={isLoadingCode ? 'Cargando...' : formData.code} readOnly className="bg-muted/50 font-mono" />
                         {isLoadingCode && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
                    </div>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="num_doc">Número de Documento</Label>
                    <div className="flex gap-2">
                        <Input id="num_doc" value={formData.num_doc} onChange={handleChange} required />
                         <Button type="button" size="icon" onClick={handleSearchDoc} disabled={isSearching}>
                            {isSearching ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4" />}
                        </Button>
                    </div>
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
                    <Label htmlFor="departamento">Departamento</Label>
                    <Select value={formData.departamento} onValueChange={handleDepartamentoChange}>
                        <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                        <SelectContent>
                            {departamentos.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="provincia">Provincia</Label>
                    <Select value={formData.provincia} onValueChange={handleProvinciaChange} disabled={!formData.departamento}>
                        <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                        <SelectContent>
                            {provincias.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="distrito">Distrito</Label>
                    <Select value={formData.distrito} onValueChange={handleDistritoChange} disabled={!formData.provincia}>
                        <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                        <SelectContent>
                             {distritos.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="ubigeo">Ubigeo</Label>
                    <Input id="ubigeo" value={formData.ubigeo} onChange={handleChange} />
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
            <DialogFooter className="pt-6">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit" disabled={isLoading || isLoadingCode}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                    Guardar
                </Button>
            </DialogFooter>
        </form>
    );
}


    