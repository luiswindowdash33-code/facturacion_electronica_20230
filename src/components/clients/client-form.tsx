'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import type { Client } from '@/app/(app)/clients/page';
import { findClientByDoc, getNextClientCode } from '@/app/(app)/clients/actions';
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

interface UbigeoEntry {
    departamento: string;
    provincia: string;
    distrito: string;
    ubigeo: string;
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

    // --- UBIGEO STATES ---
    const [selectedDepartment, setSelectedDepartment] = useState('');
    const [selectedProvince, setSelectedProvince] = useState('');
    const [selectedDistrict, setSelectedDistrict] = useState('');

    const departments = useMemo(() => [...new Set(ubigeoData.map(item => item.departamento))], []);
    
    const provinces = useMemo(() => {
        if (!selectedDepartment) return [];
        return [...new Set(ubigeoData.filter(item => item.departamento === selectedDepartment).map(item => item.provincia))];
    }, [selectedDepartment]);

    const districts = useMemo(() => {
        if (!selectedDepartment || !selectedProvince) return [];
        return ubigeoData.filter(item => item.departamento === selectedDepartment && item.provincia === selectedProvince).map(item => ({ distrito: item.distrito, ubigeo: item.ubigeo }));
    }, [selectedDepartment, selectedProvince]);
    // --- END UBIGEO STATES ---


    useEffect(() => {
        const initializeForm = async () => {
            if (client && client.id) { // Editing existing client
                setFormData({
                    code: client.code || '',
                    num_doc: client.num_doc || '',
                    name: client.name || '',
                    email: client.email || '',
                    phone: client.phone || '',
                    address: client.address || '',
                    ubigeo: client.ubigeo || '',
                });

                if (client.ubigeo) {
                    const match = ubigeoData.find(u => u.ubigeo === client.ubigeo);
                    if (match) {
                        setSelectedDepartment(match.departamento);
                        // We need to wait for department to set to derive provinces
                        setTimeout(() => setSelectedProvince(match.provincia), 0);
                        // We need to wait for province to set to derive districts
                        setTimeout(() => setSelectedDistrict(match.distrito), 0);
                    }
                }

            } else { // Creating a new client
                setIsLoadingCode(true);
                const { data: nextCode, error } = await getNextClientCode();
                if (error) {
                    toast({ variant: 'destructive', title: 'Error de Código', description: error });
                }
                setFormData({
                    code: client?.code || nextCode || '',
                    num_doc: client?.num_doc || '',
                    name: client?.name || '',
                    email: client?.email || '',
                    phone: client?.phone || '',
                    address: client?.address || '',
                    ubigeo: client?.ubigeo || '',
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
        const result = await queryRucDni(formData.num_doc);
        
        if (result.error || !result.data) {
            toast({ variant: 'destructive', title: 'Error en Búsqueda', description: result.error || 'No se encontró el documento.' });
        } else {
            const clientData = result.data;
            setFormData(prev => ({
                ...prev,
                name: clientData.name || '',
                address: clientData.address || '',
                ubigeo: clientData.ubigeo || '',
            }));
             if (clientData.ubigeo) {
                const match = ubigeoData.find(u => u.ubigeo === clientData.ubigeo);
                if (match) {
                    setSelectedDepartment(match.departamento);
                    setTimeout(() => setSelectedProvince(match.provincia), 0);
                    setTimeout(() => setSelectedDistrict(match.distrito), 0);
                }
            } else {
                setSelectedDepartment('');
                setSelectedProvince('');
                setSelectedDistrict('');
            }
            toast({ title: 'Éxito', description: "Datos encontrados y cargados en el formulario." });
        }
        setIsSearching(false);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
    };

    // --- UBIGEO HANDLERS ---
    const handleDepartmentChange = (value: string) => {
        setSelectedDepartment(value);
        setSelectedProvince('');
        setSelectedDistrict('');
        setFormData(prev => ({ ...prev, ubigeo: '' }));
    };
    const handleProvinceChange = (value: string) => {
        setSelectedProvince(value);
        setSelectedDistrict('');
        setFormData(prev => ({ ...prev, ubigeo: '' }));
    };
    const handleDistrictChange = (value: string) => {
        const match = districts.find(d => d.distrito === value);
        if (match) {
            setSelectedDistrict(match.distrito);
            setFormData(prev => ({ ...prev, ubigeo: match.ubigeo }));
        }
    };
    // --- END UBIGEO HANDLERS ---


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

                <div className="md:col-span-2 p-4 border rounded-lg space-y-4 bg-muted/30">
                    <h4 className="font-semibold text-sm">Selección de Ubigeo</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                         <div className="space-y-2">
                            <Label>Departamento</Label>
                            <Select value={selectedDepartment} onValueChange={handleDepartmentChange}>
                                <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                                <SelectContent>
                                    {departments.map(dep => <SelectItem key={dep} value={dep}>{dep}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>Provincia</Label>
                            <Select value={selectedProvince} onValueChange={handleProvinceChange} disabled={!selectedDepartment}>
                                <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                                <SelectContent>
                                    {provinces.map(prov => <SelectItem key={prov} value={prov}>{prov}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>Distrito</Label>
                            <Select value={selectedDistrict} onValueChange={handleDistrictChange} disabled={!selectedProvince}>
                                <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                                <SelectContent>
                                    {districts.map(dist => <SelectItem key={dist.ubigeo} value={dist.distrito}>{dist.distrito}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    {selectedDistrict && (
                        <div className="text-xs text-muted-foreground pt-2">
                            Selección: {selectedDepartment} &gt; {selectedProvince} &gt; {selectedDistrict}
                        </div>
                    )}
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
