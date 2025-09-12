
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useState } from "react";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle } from "lucide-react";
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

    const handleToggleActive = (branchId: string) => {
        setBranches(currentBranches => 
            currentBranches.map(branch => {
                if (branch.id === branchId) {
                    return { ...branch, is_active: !branch.is_active };
                }
                return branch;
            })
        );
    };

    return (
        <div className="flex flex-col gap-8 p-4 md:p-8">
            <header>
                <h1 className="text-3xl font-bold tracking-tight">Empresa</h1>
                <p className="text-muted-foreground">Gestión de la información de su empresa y sucursales.</p>
            </header>

            {branches.map(branch => (
                <Card key={branch.id} className="shadow-lg">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-2xl">
                               <Building className="h-6 w-6 text-primary" /> {branch.name}
                               {branch.is_active && (
                                    <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                        <CheckCircle className="h-4 w-4 mr-1"/>
                                        Activa
                                    </Badge>
                               )}
                            </CardTitle>
                            <CardDescription>{branch.razon_social} | RUC: {branch.ruc}</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                             <Button onClick={() => handleToggleActive(branch.id)}>
                                {branch.is_active ? 'Desactivar' : 'Activar Sucursal'}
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
                            <InfoItem icon={MapPin} label="Dirección" value={branch.address} />
                            <InfoItem icon={MapPin} label="Distrito" value={branch.district} />
                            <InfoItem icon={MapPin} label="Provincia" value={branch.province} />
                            <InfoItem icon={MapPin} label="Departamento" value={branch.department} />
                            <InfoItem icon={Phone} label="Teléfono" value={branch.phone} />
                            <InfoItem icon={Mail} label="Correo Electrónico" value={branch.email} />
                        </div>
                    </CardContent>
                </Card>
            ))}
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
