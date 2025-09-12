
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useState } from "react";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const branchesData = [
  {
    id: 'principal',
    name: 'Sucursal Principal',
    razon_social: 'Luis Lopez SAC',
    ruc: '20415800369',
    address: 'Av. El Sol 123, Piso 4',
    district: 'Cusco',
    province: 'Cusco',
    department: 'Cusco',
    phone: '(084) 223344',
    email: 'principal@luislopezsac.com',
    is_active: true,
  },
  {
    id: 'secundaria',
    name: 'Sucursal Secundaria',
    razon_social: 'Luis Lopez SAC',
    ruc: '20415800369',
    address: 'Calle Las Begonias 456',
    district: 'San Isidro',
    province: 'Lima',
    department: 'Lima',
    phone: '(01) 4455667',
    email: 'secundaria@luislopezsac.com',
    is_active: false,
  }
];

export default function EmpresaPage() {
    const [branches, setBranches] = useState(branchesData);
    const [currentIndex, setCurrentIndex] = useState(0);

    const handleToggleActive = (branchId: string) => {
        setBranches(currentBranches => 
            currentBranches.map(branch => ({
                 ...branch,
                 is_active: branch.id === branchId
            }))
        );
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

    const currentBranch = branches[currentIndex];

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
                         <Button onClick={() => handleToggleActive(currentBranch.id)} variant={currentBranch.is_active ? 'destructive' : 'default'}>
                            {currentBranch.is_active ? 'Desactivar' : 'Activar Sucursal'}
                        </Button>
                        <Button variant="outline" onClick={() => {}}>
                            <FilePenLine className="h-4 w-4 mr-2" />
                            Editar
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Separator className="my-4" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                        <InfoItem icon={MapPin} label="Dirección" value={currentBranch.address} />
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
                    <span className="text-sm text-muted-foreground">Navegar entre sucursales</span>
                    <Button variant="ghost" onClick={handleNext} disabled={currentIndex === branches.length - 1}>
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
                <p className="text-sm text-muted-foreground">{value}</p>
            </div>
        </div>
    )
}
