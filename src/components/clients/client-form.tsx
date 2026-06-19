
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/app/clients/page';
import { getNextClientCode, findClientByDoc, queryRucDni } from '@/app/app/clients/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Search, Database, Globe } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ubigeoData from '@/lib/ubigeo-peru.json';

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
    });

    const [departments, setDepartments] = useState<string[]>([]);
    const [provinces, setProvinces] = useState<string[]>([]);
    const [districts, setDistricts] = useState<string[]>([]);

    const [selectedLocation, setSelectedLocation] = useState({
        department: '',
        province: '',
        district: ''
    });

    useEffect(() => {
        const initializeForm = async () => {
            if (client) {
                const initialData = {
                    code: client.code || '',
                    num_doc: client.num_doc || '',
                    name: client.name || '',
                    email: client.email || '',
                    phone: client.phone || '',
                    address: client.address || '',
                    ubigeo: client.ubigeo || '',
                };
                setFormData(initialData);
                
                if (client.ubigeo) {
                    const match = ubigeoData.find(item => item.ubigeo === client.ubigeo);
                    if (match) {
                        const uniqueProvinces = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento).map(item => item.provincia))];
                        const uniqueDistricts = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento && item.provincia === match.provincia).map(item => item.distrito))];
                        setProvinces(uniqueProvinces);
                        setDistricts(uniqueDistricts);
                        setSelectedLocation({ department: match.departamento, province: match.provincia, district: match.distrito });
                    }
                }
                setIsLoadingCode(false);
            } else {
                setIsLoadingCode(true);
                try {
                    const result = await getNextClientCode();
                    if (!result.error) {
                        setFormData(prev => ({ ...prev, code: result.data || '' }));
                    }
                } finally {
                    setIsLoadingCode(false);
                }
            }
        };
        initializeForm();
        const uniqueDepartments = [...new Set(ubigeoData.map(item => item.departamento))];
        setDepartments(uniqueDepartments);
    }, [client, toast]);


    const handleSearchDoc = async () => {
        if (!formData.num_doc) return;
        setIsSearching(true);
        try {
            // 1. BUSCAR PRIMERO EN BASE DE DATOS LOCAL (SUPABASE)
            const localResult = await findClientByDoc(formData.num_doc);
            if (localResult.data) {
                const found = localResult.data;
                setFormData(prev => ({
                    ...prev,
                    name: found.name || '',
                    address: found.address || '',
                    ubigeo: found.ubigeo || '',
                    email: found.email || '',
                    phone: found.phone || '',
                }));
                toast({ title: 'Cliente Registrado', description: 'Información cargada desde la base de datos interna.' });
                
                if (found.ubigeo) {
                    const match = ubigeoData.find(item => item.ubigeo === found.ubigeo);
                    if (match) {
                        const uniqueProvinces = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento).map(item => item.provincia))];
                        const uniqueDistricts = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento && item.provincia === match.provincia).map(item => item.distrito))];
                        setProvinces(uniqueProvinces);
                        setDistricts(uniqueDistricts);
                        setSelectedLocation({ department: match.departamento, province: match.provincia, district: match.distrito });
                    }
                }
                setIsSearching(false);
                return;
            }

            // 2. SI NO EXISTE, BUSCAR EN SUNAT/RENIEC (EXTERNO)
            const apiResult = await queryRucDni(formData.num_doc);
            if (apiResult.data) {
                setFormData(prev => ({
                    ...prev,
                    name: apiResult.data.name || '',
                    address: apiResult.data.address || '',
                    ubigeo: apiResult.data.ubigeo || '',
                }));
                toast({ title: 'Encontrado en SUNAT', description: 'Datos obtenidos desde el servicio externo.' });
                
                 if (apiResult.data.ubigeo) {
                    const match = ubigeoData.find(item => item.ubigeo === apiResult.data.ubigeo);
                    if (match) {
                        const uniqueProvinces = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento).map(item => item.provincia))];
                        const uniqueDistricts = [...new Set(ubigeoData.filter(item => item.departamento === match.departamento && item.provincia === match.provincia).map(item => item.distrito))];
                        setProvinces(uniqueProvinces);
                        setDistricts(uniqueDistricts);
                        setSelectedLocation({ department: match.departamento, province: match.provincia, district: match.distrito });
                    }
                }
            } else {
                toast({ variant: 'default', title: 'No encontrado', description: 'No se hallaron datos en la red. Por favor registre manualmente.' });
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

    const handleDepartmentChange = (department: string) => {
        setSelectedLocation({ department, province: '', district: '' });
        const uniqueProvinces = [...new Set(ubigeoData.filter(item => item.departamento === department).map(item => item.provincia))];
        setProvinces(uniqueProvinces);
        setDistricts([]);
    };

    const handleProvinceChange = (province: string) => {
        setSelectedLocation(prev => ({ ...prev, province, district: '' }));
        const uniqueDistricts = [...new Set(ubigeoData.filter(item => item.departamento === selectedLocation.department && item.provincia === province).map(item => item.distrito))];
        setDistricts(uniqueDistricts);
    };

    const handleDistrictChange = (district: string) => {
        setSelectedLocation(prev => ({ ...prev, district }));
    };
    
    useEffect(() => {
        if (selectedLocation.department && selectedLocation.province && selectedLocation.district) {
            const match = ubigeoData.find(
                item =>
                    item.departamento === selectedLocation.department &&
                    item.provincia === selectedLocation.province &&
                    item.distrito === selectedLocation.district
            );
            if (match) {
                setFormData(prev => ({ ...prev, ubigeo: match.ubigeo }));
            }
        }
    }, [selectedLocation.district, selectedLocation.department, selectedLocation.province]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.ubigeo) {
            toast({ variant: 'destructive', title: 'Ubigeo Requerido', description: 'Por favor seleccione departamento, provincia y distrito.' });
            return;
        }
        setIsLoading(true);
        await onSave(formData);
        setIsLoading(false);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 py-4 max-h-[70vh] overflow-y-auto px-1 text-foreground">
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
                         <Button type="button" size="icon" onClick={handleSearchDoc} disabled={isSearching} className="flex-shrink-0">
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

                <div className="grid grid-cols-3 gap-x-2 md:col-span-2">
                    <div className="space-y-1">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground">Departamento</Label>
                        <Select onValueChange={handleDepartmentChange} value={selectedLocation.department}>
                            <SelectTrigger className="h-9"><SelectValue placeholder="Elegir..." /></SelectTrigger>
                            <SelectContent>
                                {departments.map(dep => <SelectItem key={dep} value={dep}>{dep}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground">Provincia</Label>
                        <Select onValueChange={handleProvinceChange} value={selectedLocation.province} disabled={!selectedLocation.department}>
                            <SelectTrigger className="h-9"><SelectValue placeholder="Elegir..." /></SelectTrigger>
                            <SelectContent>
                                {provinces.map(prov => <SelectItem key={prov} value={prov}>{prov}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-1">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground">Distrito</Label>
                        <Select onValueChange={handleDistrictChange} value={selectedLocation.district} disabled={!selectedLocation.province}>
                            <SelectTrigger className="h-9"><SelectValue placeholder="Elegir..." /></SelectTrigger>
                            <SelectContent>
                                {districts.map(dist => <SelectItem key={dist} value={dist}>{dist}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                
                <div className="space-y-2">
                    <Label htmlFor="ubigeo">Ubigeo</Label>
                    <Input id="ubigeo" value={formData.ubigeo} readOnly className="bg-muted/50 h-9" />
                </div>
                
                <div className="space-y-2">
                    <Label htmlFor="email">Correo Electrónico</Label>
                    <Input id="email" type="email" value={formData.email} onChange={handleChange} className="h-9" />
                </div>
                <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input id="phone" value={formData.phone} onChange={handleChange} className="h-9" />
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
