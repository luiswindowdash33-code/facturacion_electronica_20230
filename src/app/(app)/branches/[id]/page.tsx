
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useParams, useRouter } from "next/navigation";
import { Building, Mail, MapPin, Phone, FilePenLine } from "lucide-react";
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

const branchData: { [key: string]: any } = {
  principal: {
    id: 'principal',
    name: 'Sucursal Principal',
    ruc: '20415800369',
    razonSocial: 'Luis Lopez SAC',
    address: 'Av. El Sol 123, Piso 4',
    district: 'Cusco',
    province: 'Cusco',
    department: 'Cusco',
    phone: '(084) 223344',
    email: 'principal@luislopezsac.com',
    next: 'secundaria',
    prev: null
  },
  secundaria: {
    id: 'secundaria',
    name: 'Sucursal Secundaria',
    ruc: '20415800369',
    razonSocial: 'Luis Lopez SAC',
    address: 'Calle Las Begonias 456',
    district: 'San Isidro',
    province: 'Lima',
    department: 'Lima',
    phone: '(01) 4455667',
    email: 'secundaria@luislopezsac.com',
    next: null,
    prev: 'principal'
  }
};


export default function BranchDetailPage() {
    const params = useParams();
    const router = useRouter();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [branch, setBranch] = useState<any>(null);
    const id = Array.isArray(params.id) ? params.id[0] : params.id;

    useEffect(() => {
        const currentBranch = branchData[id] || branchData.principal;
        setBranch(currentBranch);
    }, [id]);

    const navigateTo = (targetId: string | null) => {
        if(targetId) {
            router.push(`/branches/${targetId}`);
        }
    }

    if (!branch) {
      return <div className="p-8">Cargando...</div>;
    }

    return (
      <>
        <div className="flex flex-col gap-8 p-4 md:p-8">
            <header>
                <h1 className="text-3xl font-bold tracking-tight">Detalle de Sucursal</h1>
                <p className="text-muted-foreground">Información detallada de la sucursal seleccionada.</p>
            </header>

            <Card className="shadow-lg">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-2xl">
                           <Building className="h-6 w-6 text-primary" /> {branch.name}
                        </CardTitle>
                        <CardDescription>{branch.razonSocial} | RUC: {branch.ruc}</CardDescription>
                    </div>
                    <Button variant="outline" onClick={() => setIsModalOpen(true)}>
                        <FilePenLine className="h-4 w-4 mr-2" />
                        Editar
                    </Button>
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
                    onClick={(e) => { e.preventDefault(); navigateTo(branch.prev); }} 
                    className={!branch.prev ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                 <PaginationItem>
                   <span className="p-2 text-sm text-muted-foreground">Navegar entre sucursales</span>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo(branch.next); }}
                    className={!branch.next ? 'pointer-events-none opacity-50' : ''}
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
                    onSave={() => setIsModalOpen(false)}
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
                <p className="text-sm text-muted-foreground">{value}</p>
            </div>
        </div>
    )
}
