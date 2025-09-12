
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useParams, useRouter } from "next/navigation";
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
import { getBranchById, setActiveBranch, getBranches } from "../actions";
import { useToast } from "@/hooks/use-toast";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function BranchDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { toast } = useToast();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [branch, setBranch] = useState<any>(null);
    const [allBranches, setAllBranches] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [currentUser, setCurrentUser] = useState<any>(null);

    const id = Number(Array.isArray(params.id) ? params.id[0] : params.id);

    const fetchData = async () => {
      setLoading(true);
      const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      if (storedUser) {
        setCurrentUser(JSON.parse(storedUser));
      }

      const [{ data: branchData, error: branchError }, { data: allBranchesData, error: allBranchesError }] = await Promise.all([
        getBranchById(id),
        getBranches()
      ]);

      if (branchError) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar la sucursal.' });
        router.push('/branches'); // Redirect if branch not found
      } else {
        setBranch(branchData);
      }

      if (allBranchesError) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las sucursales.' });
      } else {
        setAllBranches(allBranchesData || []);
      }

      setLoading(false);
    }

    useEffect(() => {
        if(id) {
            fetchData();
        }
    }, [id]);

    const handleSetActiveBranch = async () => {
        if(!branch) return;
        setActionLoading(true);
        const result = await setActiveBranch(branch.id);
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Éxito', description: 'Sucursal activada correctamente.' });
            fetchData(); // Refrescar datos para mostrar el estado actualizado
        }
        setActionLoading(false);
    };

    const navigateTo = (targetId: number | null) => {
        if(targetId) {
            router.push(`/branches/${targetId}`);
        }
    }

    if (loading) {
      return <div className="p-8 flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin"/></div>;
    }
    
    if (!branch) {
      return <div className="p-8">Sucursal no encontrada.</div>;
    }
    
    const currentIndex = allBranches.findIndex(b => b.id === branch.id);
    const prevBranchId = currentIndex > 0 ? allBranches[currentIndex - 1].id : null;
    const nextBranchId = currentIndex < allBranches.length - 1 ? allBranches[currentIndex + 1].id : null;

    const isCurrentBranchActive = branch.is_active;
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
                        <CardDescription>{branch.razon_social} | RUC: {branch.ruc}</CardDescription>
                    </div>
                     <div className="flex items-center gap-2">
                         {isAdministrator && !isCurrentBranchActive && (
                            <Button onClick={handleSetActiveBranch} disabled={actionLoading}>
                                {actionLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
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
                    onClick={(e) => { e.preventDefault(); navigateTo(prevBranchId); }} 
                    className={!prevBranchId ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                 <PaginationItem>
                   <span className="p-2 text-sm text-muted-foreground">Navegar entre sucursales</span>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo(nextBranchId); }}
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
                    onSave={() => { setIsModalOpen(false); fetchData(); }}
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
