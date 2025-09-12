'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useState, useEffect } from "react";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, ChevronLeft, ChevronRight, Loader2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getBranches, setActiveBranch, updateBranch } from "./actions";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmpresaForm } from "@/components/empresa/empresa-form";

export type Branch = {
  id: number;
  name: string;
  razon_social: string;
  ruc: string;
  direccion: string;
  district: string;
  province: string;
  department: string;
  phone: string;
  email: string;
  is_active: boolean;
};

export default function EmpresaPage() {
    const { toast } = useToast();
    const [branches, setBranches] = useState<Branch[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);

    const fetchBranches = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await getBranches();
            if (result.error) throw new Error(result.error);
            setBranches(result.data || []);
        } catch (e: any) {
            setError(e.message);
            toast({ variant: 'destructive', title: 'Error', description: `No se pudieron cargar las sucursales: ${e.message}` });
        } finally {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        fetchBranches();
    }, []);

    const handleToggleActive = async (branchId: number, currentStatus: boolean) => {
        if (currentStatus) return; // Cannot deactivate the active branch from here for safety
        
        toast({ title: 'Procesando...', description: 'Activando sucursal...' });
        const result = await setActiveBranch(branchId);

        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Éxito', description: 'Sucursal activada correctamente.' });
            fetchBranches(); // Re-fetch to update UI
        }
    };
    
    const handleEdit = (branch: Branch) => {
        setSelectedBranch(branch);
        setIsModalOpen(true);
    };

    const handleSave = async (formData: Partial<Branch>) => {
        if (!selectedBranch) return;

        toast({ title: 'Actualizando...', description: 'Guardando cambios en la sucursal...' });
        const result = await updateBranch(selectedBranch.id, formData);
        
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Éxito', description: 'Sucursal actualizada correctamente.' });
            fetchBranches();
            setIsModalOpen(false);
            setSelectedBranch(null);
        }
    };


    const handleNext = () => {
        if (currentIndex < branches.length - 1) {
            setCurrentIndex(currentIndex + 1);
        }
    };

    const handlePrev = () => {
        if (currentIndex > 0) {
            setCurrentIndex(currentIndex - 1);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-full p-8">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                <p className="mt-4 text-muted-foreground">Cargando sucursales...</p>
            </div>
        );
    }
    
    if (error) {
         return (
            <div className="flex flex-col items-center justify-center h-full p-8 text-destructive">
                <AlertTriangle className="h-12 w-12" />
                <p className="mt-4 font-semibold">Error al cargar los datos</p>
                <p className="text-sm text-muted-foreground">{error}</p>
            </div>
        );
    }

    if (branches.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                 <Building className="h-12 w-12 text-muted-foreground" />
                <p className="mt-4 font-semibold">No se encontraron sucursales</p>
                <p className="text-sm text-muted-foreground">No hay datos en la tabla 'empresas'.</p>
            </div>
        );
    }

    const currentBranch = branches[currentIndex];

    return (
        <>
            <div className="flex flex-col gap-8 p-4 md:p-8">
                <header>
                    <h1 className="text-3xl font-bold tracking-tight">Gestión de Empresa</h1>
                    <p className="text-muted-foreground">Información detallada de la empresa y sus sucursales.</p>
                </header>

                <Card key={currentBranch.id} className="shadow-lg">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-2xl">
                            <Building className="h-6 w-6 text-primary" /> {currentBranch.name}
                            {currentBranch.is_active && (
                                    <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                        <CheckCircle className="h-4 w-4 mr-1"/>
                                        Activa
                                    </Badge>
                            )}
                            </CardTitle>
                            <CardDescription>{currentBranch.razon_social} | RUC: {currentBranch.ruc}</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            {!currentBranch.is_active && (
                                <Button onClick={() => handleToggleActive(currentBranch.id, currentBranch.is_active)} variant="outline">
                                    Activar Sucursal
                                </Button>
                            )}
                            <Button variant="outline" onClick={() => handleEdit(currentBranch)}>
                                <FilePenLine className="h-4 w-4 mr-2" />
                                Editar
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <Separator className="my-4" />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                            <InfoItem icon={MapPin} label="Dirección" value={currentBranch.direccion} />
                            <InfoItem icon={MapPin} label="Distrito" value={currentBranch.district} />
                            <InfoItem icon={MapPin} label="Provincia" value={currentBranch.province} />
                            <InfoItem icon={MapPin} label="Departamento" value={currentBranch.department} />
                            <InfoItem icon={Phone} label="Teléfono" value={currentBranch.phone} />
                            <InfoItem icon={Mail} label="Correo Electrónico" value={currentBranch.email} />
                        </div>
                    </CardContent>
                    <CardFooter className="flex items-center justify-between bg-muted/50 px-6 py-3 mt-6">
                        <Button variant="ghost" onClick={handlePrev} disabled={currentIndex === 0}>
                            <ChevronLeft className="h-4 w-4 mr-1" />
                            Anterior
                        </Button>
                        <span className="text-sm text-muted-foreground">{currentIndex + 1} de {branches.length}</span>
                        <Button variant="ghost" onClick={handleNext} disabled={currentIndex === branches.length - 1}>
                            Siguiente
                            <ChevronRight className="h-4 w-4 ml-1" />
                        </Button>
                    </CardFooter>
                </Card>
            </div>
             <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[650px]">
                    <DialogHeader>
                        <DialogTitle>Editar Sucursal</DialogTitle>
                    </DialogHeader>
                    <EmpresaForm 
                        branch={selectedBranch}
                        onSave={handleSave}
                        onCancel={() => setIsModalOpen(false)}
                    />
                </DialogContent>
            </Dialog>
        </>
    );
}

function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType, label: string, value: string }) {
    return (
        <div className="flex items-start gap-3">
            <Icon className="h-5 w-5 mt-1 text-muted-foreground flex-shrink-0" />
            <div>
                <p className="text-sm font-semibold text-card-foreground">{label}</p>
                <p className="text-sm text-muted-foreground">{value || '-'}</p>
            </div>
        </div>
    )
}
