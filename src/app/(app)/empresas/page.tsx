
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useState, useEffect } from "react";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, ChevronLeft, ChevronRight, Loader2, AlertTriangle, PlusCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmpresaForm } from "@/components/empresa/empresa-form";
import { useToast } from "@/hooks/use-toast";
import { getBranches, updateBranch, setActiveBranch, createBranch, deactivateBranch } from "./actions";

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

function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType, label: string, value: string | null }) {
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

function EmpresaSkeleton() {
    return (
        <Card className="shadow-lg animate-pulse">
            <CardHeader className="flex flex-row items-center justify-between">
                <div className="space-y-2">
                    <div className="h-7 w-48 bg-muted rounded"></div>
                    <div className="h-4 w-64 bg-muted rounded"></div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="h-10 w-24 bg-muted rounded-md"></div>
                    <div className="h-10 w-24 bg-muted rounded-md"></div>
                </div>
            </CardHeader>
            <CardContent>
                <Separator className="my-4" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                    {Array(6).fill(0).map((_, i) => (
                         <div key={i} className="flex items-start gap-3">
                            <div className="h-5 w-5 bg-muted rounded-full mt-1"></div>
                            <div className="space-y-2">
                                <div className="h-4 w-20 bg-muted rounded"></div>
                                <div className="h-4 w-32 bg-muted rounded"></div>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
            <CardFooter className="flex items-center justify-between bg-muted/50 px-6 py-3 mt-6">
                 <div className="h-9 w-24 bg-muted/50 rounded-md"></div>
                 <div className="h-4 w-16 bg-muted/50 rounded"></div>
                 <div className="h-9 w-24 bg-muted/50 rounded-md"></div>
            </CardFooter>
        </Card>
    )
}

export default function EmpresaPage() {
    const { toast } = useToast();
    const [branches, setBranches] = useState<Branch[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    const fetchBranches = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await getBranches();
            if (result.error) throw new Error(result.error);
            const fetchedBranches = result.data || [];
            setBranches(fetchedBranches);
            
            if (fetchedBranches.length > 0) {
              const activeIndex = fetchedBranches.findIndex(b => b.is_active);
              setCurrentIndex(activeIndex !== -1 ? activeIndex : 0);
            }

        } catch (e: any) {
            setError(e.message);
            setBranches([]);
        } finally {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        fetchBranches();
    }, []);

    const handleToggleActive = async (branch: Branch) => {
        const result = branch.is_active 
            ? await deactivateBranch(branch.id)
            : await setActiveBranch(branch.id);
        
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Éxito', description: `Sucursal ${branch.is_active ? 'desactivada' : 'activada'} correctamente.` });
            fetchBranches(); // Recargar datos para reflejar el cambio
        }
    };

    const handleEdit = (branch: Branch) => {
        setSelectedBranch(branch);
        setIsCreating(false);
        setIsModalOpen(true);
    };

    const handleCreate = () => {
        setSelectedBranch(null);
        setIsCreating(true);
        setIsModalOpen(true);
    };
    
    const handleSave = async (formData: Partial<Branch>) => {
        let result;
        if (isCreating) {
            result = await createBranch(formData);
             if (result.error) {
                toast({ variant: 'destructive', title: 'Error al Crear', description: result.error });
            } else {
                toast({ title: 'Éxito', description: 'Sucursal creada correctamente.' });
                setIsModalOpen(false);
                fetchBranches();
            }
        } else if (selectedBranch) {
            result = await updateBranch(selectedBranch.id, formData);
            if (result.error) {
                toast({ variant: 'destructive', title: 'Error al Actualizar', description: result.error });
            } else {
                toast({ title: 'Éxito', description: 'Sucursal actualizada correctamente.' });
                setIsModalOpen(false);
                fetchBranches();
            }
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
             <div className="flex flex-col gap-8 p-4 md:p-8">
                <header>
                    <h1 className="text-3xl font-bold tracking-tight">Gestión de Empresa</h1>
                    <p className="text-muted-foreground">Información detallada de la empresa y sus sucursales.</p>
                </header>
                <EmpresaSkeleton />
            </div>
        )
    }

    if (error) {
        return (
             <div className="flex flex-col items-center justify-center h-[calc(100vh-200px)] text-center p-4">
                <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
                <h2 className="text-xl font-semibold text-destructive">Error al Cargar Sucursales</h2>
                <p className="text-muted-foreground mt-2 max-w-md">{error}</p>
                 <Button onClick={fetchBranches} className="mt-6">Volver a intentar</Button>
            </div>
        )
    }

    if (branches.length === 0) {
        return (
            <>
            <div className="flex flex-col items-center justify-center h-[calc(100vh-200px)] text-center p-4">
                <Building className="h-12 w-12 text-muted-foreground mb-4" />
                <h2 className="text-xl font-semibold">No hay Sucursales Registradas</h2>
                <p className="text-muted-foreground mt-2 max-w-md">Parece que aún no has creado ninguna sucursal. Haz clic para agregar la primera.</p>
                <Button onClick={handleCreate} className="mt-6">
                    <PlusCircle className="h-4 w-4 mr-2" />
                    Crear Sucursal
                </Button>
            </div>
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[650px]">
                    <DialogHeader>
                        <DialogTitle>{isCreating ? 'Crear Nueva Sucursal' : 'Editar Sucursal'}</DialogTitle>
                    </DialogHeader>
                    <EmpresaForm
                        branch={selectedBranch}
                        onSave={handleSave}
                        onCancel={() => setIsModalOpen(false)}
                    />
                </DialogContent>
            </Dialog>
            </>
        )
    }

    const currentBranch = branches[currentIndex];

    return (
        <>
            <div className="flex flex-col gap-8 p-4 md:p-8">
                <header className="flex justify-between items-start">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight">Gestión de Empresa</h1>
                        <p className="text-muted-foreground">Información detallada de la empresa y sus sucursales.</p>
                    </div>
                    <Button onClick={handleCreate}>
                        <PlusCircle className="h-4 w-4 mr-2" />
                        Nueva Sucursal
                    </Button>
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
                            <Button 
                                variant={currentBranch.is_active ? 'destructive' : 'default'} 
                                onClick={() => handleToggleActive(currentBranch)}
                            >
                                {currentBranch.is_active ? 'Desactivar Sucursal' : 'Activar Sucursal'}
                            </Button>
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
                        <DialogTitle>{isCreating ? 'Crear Nueva Sucursal' : 'Editar Sucursal'}</DialogTitle>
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
