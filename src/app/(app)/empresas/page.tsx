
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { getBranches } from "../branches/actions"; // Re-using actions from branches
import { useToast } from "@/hooks/use-toast";

export default function EmpresaPage() {
    const { toast } = useToast();
    const [company, setCompany] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
      setLoading(true);
      
      const { data, error } = await getBranches();

      if (error) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar la información de la empresa.' });
        setCompany(null);
      } else {
        const activeCompany = data?.find(c => c.is_active);
        // If there's an active company, show it. Otherwise, show the first one in the list.
        setCompany(activeCompany || data?.[0] || null);
      }

      setLoading(false);
    }

    useEffect(() => {
        fetchData();
    }, []);

    if (loading) {
      return <div className="p-8 flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin"/></div>;
    }
    
    if (!company) {
      return (
         <div className="flex flex-col gap-8 p-4 md:p-8">
          <header>
            <h1 className="text-3xl font-bold tracking-tight">Empresa</h1>
            <p className="text-muted-foreground">
              Gestión de la información de su empresa.
            </p>
          </header>
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm h-[50vh]">
            <div className="flex flex-col items-center gap-1 text-center">
              <h3 className="text-2xl font-bold tracking-tight">
                No hay empresas registradas
              </h3>
              <p className="text-sm text-muted-foreground">
                Vaya a la sección de configuración para añadir una empresa.
              </p>
            </div>
          </div>
        </div>
      );
    }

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
