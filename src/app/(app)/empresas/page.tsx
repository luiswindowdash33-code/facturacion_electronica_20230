
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, Loader2 } from "lucide-react";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
} from "@/components/ui/pagination"
import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BranchForm } from "@/components/branches/branch-form";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

// Static data for demonstration
const staticBranches = {
  principal: {
    id: 'principal',
    name: 'Sucursal Principal',
    ruc: '20415800369',
    razon_social: 'Luis Lopez SAC',
    address: 'Av. El Sol 123, Piso 4',
    district: 'Cusco',
    province: 'Cusco',
    department: 'Cusco',
    phone: '(084) 223344',
    email: 'principal@luislopezsac.com',
  },
  secundaria: {
    id: 'secundaria',
    name: 'Sucursal Secundaria',
    ruc: '20415800369',
    razon_social: 'Luis Lopez SAC',
    address: 'Calle Las Begonias 456',
    district: 'San Isidro',
    province: 'Lima',
    department: 'Lima',
    phone: '(01) 4455667',
    email: 'secundaria@luislopezsac.com',
  }
};

const branchOrder = ['principal', 'secundaria'];

export default function EmpresasPage() {
    const [currentBranchId, setCurrentBranchId] = useState('principal');
    const [activeBranchId, setActiveBranchId] = useState('principal'); // 'principal' is active by default
    const [isModalOpen, setIsModalOpen] = useState(false);
    const { toast } = useToast();

    const branch = staticBranches[currentBranchId as keyof typeof staticBranches];

    const navigateTo = (direction: 'prev' | 'next') => {
        const currentIndex = branchOrder.indexOf(currentBranchId);
        if (direction === 'next' && currentIndex < branchOrder.length - 1) {
            setCurrentBranchId(branchOrder[currentIndex + 1]);
        } else if (direction === 'prev' && currentIndex > 0) {
            setCurrentBranchId(branchOrder[currentIndex - 1]);
        }
    };
    
    const currentIndex = branchOrder.indexOf(currentBranchId);
    const prevBranchId = currentIndex > 0 ? branchOrder[currentIndex - 1] : null;
    const nextBranchId = currentIndex < branchOrder.length - 1 ? branchOrder[currentIndex + 1] : null;

    const handleToggleActiveBranch = () => {
      if (currentBranchId === activeBranchId) {
        // If it's already active, we deactivate it (though you can't have NO active branch)
        // For this demo, let's just allow toggling off. The real implementation would prevent this.
        setActiveBranchId(''); 
        toast({ title: 'Sucursal Desactivada', description: `La ${branch.name} ya no es la sucursal activa.` });
      } else {
        // If it's not active, we activate it
        setActiveBranchId(currentBranchId);
        toast({ title: 'Sucursal Activada', description: `La ${branch.name} ahora es la sucursal activa.` });
      }
    };

    const isCurrentBranchActive = currentBranchId === activeBranchId;

    return (
      <>
        <div className="flex flex-col gap-8 p-4 md:p-8">
            <header>
                <h1 className="text-3xl font-bold tracking-tight">Gestión de Empresa</h1>
                <p className="text-muted-foreground">Información detallada de la empresa y sus sucursales.</p>
            </header>

            <Card className="shadow-lg">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-2xl">
                           <Building className="h-6 w-6 text-primary" /> {branch.name}
                           {isCurrentBranchActive && (
                                <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                    <CheckCircle className="h-4 w-4 mr-1"/>
                                    Activa
                                </Badge>
                           )}
                        </CardTitle>
                        <CardDescription>{branch.razon_social} | RUC: {branch.ruc}</CardDescription>
                    </div>
                     <div className="flex items-center gap-2">
                        <Button onClick={handleToggleActiveBranch} variant={isCurrentBranchActive ? "destructive" : "default"}>
                            {isCurrentBranchActive ? 'Desactivar' : 'Activar Sucursal'}
                        </Button>
                        <Button variant="outline" onClick={() => setIsModalOpen(true)}>
                            <FilePenLine className="h-4 w-4 mr-2" />
                            Editar
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Separator className="my-4" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                        <InfoItem icon={MapPin} label="Dirección" value={branch.address} />
                        <InfoItem icon={MapPin} label="Distrito" value={branch.district} />
                        <InfoItem icon={MapPin} label="Provincia" value={branch.province} />
                        <InfoItem icon={MapPin} label="Departamento" value={branch.department} />
                        <InfoItem icon={Phone} label="Teléfono" value={branch.phone} />
                        <InfoItem icon={Mail} label="Correo Electrónico" value={branch.email} />
                    </div>
                </CardContent>
            </Card>

            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo('prev'); }} 
                    className={!prevBranchId ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                 <PaginationItem>
                   <span className="p-2 text-sm text-muted-foreground">Navegar entre sucursales</span>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo('next'); }}
                    className={!nextBranchId ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
        </div>
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogContent className="sm:max-w-[650px]">
                <DialogHeader>
                    <DialogTitle>Editar Sucursal</DialogTitle>
                </DialogHeader>
                <BranchForm
                    branch={branch}
                    onSave={() => {
                        toast({ title: 'Funcionalidad en desarrollo', description: 'El guardado se conectará pronto.' });
                        setIsModalOpen(false);
                    }}
                    onCancel={() => setIsModalOpen(false)}
                />
            </DialogContent>
        </Dialog>
      </>
    );
}

function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType, label: string, value: string | null }) {
    return (
        <div className="flex items-start gap-3">
            <Icon className="h-5 w-5 mt-1 text-muted-foreground flex-shrink-0" />
            <div>
                <p className="text-sm font-semibold text-card-foreground">{label}</p>
                <p className="text-sm text-muted-foreground">{value || 'N/A'}</p>
            </div>
        </div>
    )
}
