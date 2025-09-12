
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

// Hardcoded data for demonstration purposes, as requested.
const company = {
    name: 'Sucursal de Ejemplo',
    razon_social: 'Mi Empresa S.A.C.',
    ruc: '20123456789',
    is_active: true,
    address: 'Av. Siempre Viva 742',
    district: 'Springfield',
    province: 'Springfield',
    department: 'EE.UU.',
    phone: '987654321',
    email: 'contacto@miempresa.com'
};


export default function EmpresaPage() {

    return (
        <div className="flex flex-col gap-8 p-4 md:p-8">
            <header>
                <h1 className="text-3xl font-bold tracking-tight">Detalle de la Empresa</h1>
                <p className="text-muted-foreground">Información detallada de la empresa activa.</p>
            </header>

            <Card className="shadow-lg">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-2xl">
                           <Building className="h-6 w-6 text-primary" /> {company.name}
                           {company.is_active && (
                                <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                    <CheckCircle className="h-4 w-4 mr-1"/>
                                    Activa
                                </Badge>
                           )}
                        </CardTitle>
                        <CardDescription>{company.razon_social} | RUC: {company.ruc}</CardDescription>
                    </div>
                     <div className="flex items-center gap-2">
                        {/* The edit button is currently disabled as the form is not ready */}
                        <Button variant="outline" disabled>
                            <FilePenLine className="h-4 w-4 mr-2" />
                            Editar
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Separator className="my-4" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                        <InfoItem icon={MapPin} label="Dirección" value={company.address} />
                        <InfoItem icon={MapPin} label="Distrito" value={company.district} />
                        <InfoItem icon={MapPin} label="Provincia" value={company.province} />
                        <InfoItem icon={MapPin} label="Departamento" value={company.department} />
                        <InfoItem icon={Phone} label="Teléfono" value={company.phone} />
                        <InfoItem icon={Mail} label="Correo Electrónico" value={company.email} />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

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
