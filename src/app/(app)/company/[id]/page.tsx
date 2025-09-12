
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
import { getCompanyById, setActiveCompany, getCompanies } from "../actions";
import { useToast } from "@/hooks/use-toast";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function CompanyDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { toast } = useToast();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [company, setCompany] = useState<any>(null);
    const [allCompanies, setAllCompanies] = useState<any[]>([]);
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

      const [{ data: companyData, error: companyError }, { data: allCompaniesData, error: allCompaniesError }] = await Promise.all([
        getCompanyById(id),
        getCompanies()
      ]);

      if (companyError) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudo cargar la empresa.' });
      } else {
        setCompany(companyData);
      }

      if (allCompaniesError) {
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar las empresas.' });
      } else {
        setAllCompanies(allCompaniesData || []);
      }

      setLoading(false);
    }

    useEffect(() => {
        if(id) {
            fetchData();
        }
    }, [id]);

    const handleSetActiveCompany = async () => {
        setActionLoading(true);
        const result = await setActiveCompany(company.id);
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error', description: result.error });
        } else {
            toast({ title: 'Éxito', description: 'Empresa activada correctamente.' });
            fetchData(); // Refrescar datos para mostrar el estado actualizado
        }
        setActionLoading(false);
    };

    const navigateTo = (targetId: number | null) => {
        if(targetId) {
            router.push(`/company/${targetId}`);
        }
    }

    if (loading) {
      return <div className="p-8 flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin"/></div>;
    }
    
    if (!company) {
      return <div className="p-8">Empresa no encontrada.</div>;
    }
    
    const currentIndex = allCompanies.findIndex(c => c.id === company.id);
    const prevCompanyId = currentIndex > 0 ? allCompanies[currentIndex - 1].id : null;
    const nextCompanyId = currentIndex < allCompanies.length - 1 ? allCompanies[currentIndex + 1].id : null;

    const isCurrentBranchActive = company.is_active;
    const isAdministrator = currentUser?.role === 'Administrador';

    return (
      <>
        <div className="flex flex-col gap-8 p-4 md:p-8">
            <header>
                <h1 className="text-3xl font-bold tracking-tight">Detalle de Empresa</h1>
                <p className="text-muted-foreground">Información detallada de la empresa/sucursal seleccionada.</p>
            </header>

            <Card className="shadow-lg">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-2xl">
                           <Building className="h-6 w-6 text-primary" /> {company.name}
                           {isCurrentBranchActive && (
                                <Badge className="bg-green-500/20 text-green-700 border-green-500/20">
                                    <CheckCircle className="h-4 w-4 mr-1"/>
                                    Activa
                                </Badge>
                           )}
                        </CardTitle>
                        <CardDescription>{company.razon_social} | RUC: {company.ruc}</CardDescription>
                    </div>
                     <div className="flex items-center gap-2">
                         {isAdministrator && !isCurrentBranchActive && (
                            <Button onClick={handleSetActiveCompany} disabled={actionLoading}>
                                {actionLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                Activar Empresa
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
                        <InfoItem icon={MapPin} label="Dirección" value={company.address} />
                        <InfoItem icon={MapPin} label="Distrito" value={company.district} />
                        <InfoItem icon={MapPin} label="Provincia" value={company.province} />
                        <InfoItem icon={MapPin} label="Departamento" value={company.department} />
                        <InfoItem icon={Phone} label="Teléfono" value={company.phone} />
                        <InfoItem icon={Mail} label="Correo Electrónico" value={company.email} />
                    </div>
                </CardContent>
            </Card>

            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo(prevCompanyId); }} 
                    className={!prevCompanyId ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                 <PaginationItem>
                   <span className="p-2 text-sm text-muted-foreground">Navegar entre empresas</span>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext 
                    href="#"
                    onClick={(e) => { e.preventDefault(); navigateTo(nextCompanyId); }}
                    className={!nextCompanyId ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
        </div>
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogContent className="sm:max-w-[650px]">
                <DialogHeader>
                    <DialogTitle>Editar Empresa</DialogTitle>
                </DialogHeader>
                <BranchForm
                    branch={company}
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
