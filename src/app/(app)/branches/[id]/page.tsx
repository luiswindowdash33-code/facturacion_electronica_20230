
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useParams, useRouter } from "next/navigation";
import { Building, Mail, MapPin, Phone, FilePenLine, CheckCircle } from "lucide-react";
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
import { branchData } from "@/lib/data";
import { Badge } from "@/components/ui/badge";

const DEFAULT_BRANCH_ID = 'principal';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function BranchDetailPage() {
    const params = useParams();
    const router = useRouter();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [branch, setBranch] = useState<any>(null);
    const [activeBranchId, setActiveBranchId] = useState<string>(DEFAULT_BRANCH_ID);
    const [currentUser, setCurrentUser] = useState<any>(null);

    const id = Array.isArray(params.id) ? params.id[0] : params.id;

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
            if (storedUser) {
                setCurrentUser(JSON.parse(storedUser));
            }

            const storedActiveBranch = localStorage.getItem('activeBranchId');
            if (storedActiveBranch && branchData[storedActiveBranch]) {
                setActiveBranchId(storedActiveBranch);
            }
        }

        const currentBranch = branchData[id] || branchData.principal;
        setBranch(currentBranch);
    }, [id]);

    const handleSetActiveBranch = () => {
        localStorage.setItem('activeBranchId', branch.id);
        setActiveBranchId(branch.id);
    };

    const navigateTo = (targetId: string | null) => {
        if(targetId) {
            router.push(`/branches/${targetId}`);
        }
    }

    if (!branch) {
      return <div className="p-8">Cargando...</div>;
    }
    
    const isCurrentBranchActive = activeBranchId === branch.id;
    const isAdministrator = currentUser?.role === 'Administrador';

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
                           {isCurrentBranchActive && (
                                <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                    <CheckCircle className="h-4 w-4 mr-1"/>
                                    Activa
                                </Badge>
                           )}
                        </CardTitle>
                        <CardDescription>{branch.razonSocial} | RUC: {branch.ruc}</CardDescription>
                    </div>
                     <div className="flex items-center gap-2">
                         {isAdministrator && !isCurrentBranchActive && (
                            <Button onClick={handleSetActiveBranch}>
                                Activar Sucursal
                            </Button>
                         )}
                        {isAdministrator && (
                          <Button variant="outline" onClick={() => setIsModalOpen(true)}>
                              <FilePenLine className="h-4 w-4 mr-2" />
                              Editar
                          </Button>
                        )}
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
