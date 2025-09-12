
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useState } from "react";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Branch = {
  id: string;
  name: string;
  razonSocial: string;
  ruc: string;
  direccion: string;
  distrito: string;
  provincia: string;
  departamento: string;
  phone: string;
  email: string;
  isActive: boolean;
};

const branches: Branch[] = [
  {
    id: 'principal',
    name: 'Sucursal Principal',
    razonSocial: 'Mi Negocio S.A.C.',
    ruc: '20123456789',
    direccion: 'Av. Siempre Viva 123',
    distrito: 'Springfield',
    provincia: 'Springfield',
    departamento: 'Desconocido',
    phone: '987654321',
    email: 'contacto@minegocio.com',
    isActive: true,
  },
  {
    id: 'secundaria',
    name: 'Sucursal Secundaria',
    razonSocial: 'Mi Negocio S.A.C.',
    ruc: '20123456789',
    direccion: 'Calle Falsa 456',
    distrito: 'Shelbyville',
    provincia: 'Springfield',
    departamento: 'Desconocido',
    phone: '987654322',
    email: 'secundaria@minegocio.com',
    isActive: false,
  },
];

export default function EmpresaPage() {
    const [branchData, setBranchData] = useState<Branch[]>(branches);
    const [currentIndex, setCurrentIndex] = useState(0);

    const handleToggleActive = (branchId: string) => {
        setBranchData(currentBranches => 
            currentBranches.map(branch => {
                if (branch.id === branchId) {
                    // Si es la sucursal clickeada, cambia su estado
                    return { ...branch, isActive: !branch.isActive };
                }
                // Este es el comportamiento que desactiva las otras si la actual se activa.
                // Si la que se está activando es la actual, desactiva las demás.
                if (currentBranches.find(b => b.id === branchId)?.isActive === false) {
                     return { ...branch, isActive: false };
                }
                return branch;
            })
        );
    };

    const handleNext = () => {
        if (currentIndex < branchData.length - 1) {
            setCurrentIndex(currentIndex + 1);
        }
    };

    const handlePrev = () => {
        if (currentIndex > 0) {
            setCurrentIndex(currentIndex - 1);
        }
    };

    const currentBranch = branchData[currentIndex];

    return (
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
                           {currentBranch.isActive && (
                                <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                    <CheckCircle className="h-4 w-4 mr-1"/>
                                    Activa
                                </Badge>
                           )}
                        </CardTitle>
                        <CardDescription>{currentBranch.razonSocial} | RUC: {currentBranch.ruc}</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" onClick={() => handleToggleActive(currentBranch.id)}>
                            {currentBranch.isActive ? "Desactivar" : "Activar Sucursal"}
                        </Button>
                        <Button variant="outline">
                            <FilePenLine className="h-4 w-4 mr-2" />
                            Editar
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Separator className="my-4" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                        <InfoItem icon={MapPin} label="Dirección" value={currentBranch.direccion} />
                        <InfoItem icon={MapPin} label="Distrito" value={currentBranch.distrito} />
                        <InfoItem icon={MapPin} label="Provincia" value={currentBranch.provincia} />
                        <InfoItem icon={MapPin} label="Departamento" value={currentBranch.departamento} />
                        <InfoItem icon={Phone} label="Teléfono" value={currentBranch.phone} />
                        <InfoItem icon={Mail} label="Correo Electrónico" value={currentBranch.email} />
                    </div>
                </CardContent>
                <CardFooter className="flex items-center justify-between bg-muted/50 px-6 py-3 mt-6">
                    <Button variant="ghost" onClick={handlePrev} disabled={currentIndex === 0}>
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Anterior
                    </Button>
                    <span className="text-sm text-muted-foreground">{currentIndex + 1} de {branchData.length}</span>
                    <Button variant="ghost" onClick={handleNext} disabled={currentIndex === branchData.length - 1}>
                        Siguiente
                        <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                </CardFooter>
            </Card>
        </div>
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
