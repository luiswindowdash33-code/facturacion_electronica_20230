
'use client';

import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { PlusCircle, FilePenLine, Trash2, Loader2, Users, AlertTriangle, ChevronDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ClientForm } from "@/components/clients/client-form";
import { createClient, updateClient, deleteClient, getClients } from "./actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from "@/components/ui/pagination";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export type Client = {
  id: number;
  code: string;
  num_doc: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  ubigeo: string | null;
  tienda_id: number | null;
};

export default function ClientsPage() {
  const { toast } = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchColumn, setSearchColumn] = useState<keyof Omit<Client, 'id'>>('name');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const refreshClients = async (tiendaId?: number) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await getClients(tiendaId);
      if (fetchError) {
        throw new Error(fetchError);
      }
      setClients(data || []);
    } catch (e: any) {
      setError(e.message);
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        const user = JSON.parse(storedUser);
        setCurrentUser(user);
        // Filtrar por tienda_id si no es administrador global
        const tiendaId = user.role === 'Administrador' ? undefined : user.tienda_id;
        refreshClients(tiendaId);
    } else {
        refreshClients();
    }
  }, []);

  const handleCreate = () => {
    setSelectedClient(null);
    setIsCreating(true);
    setIsModalOpen(true);
  };

  const handleEdit = (client: Client) => {
    setSelectedClient(client);
    setIsCreating(false);
    setIsModalOpen(true);
  };
  
  const handleSave = async (formData: Partial<Client>) => {
    // Inyectar el ID de la tienda actual al guardar
    const tiendaId = currentUser?.role === 'Administrador' ? undefined : currentUser?.tienda_id;
    const finalData = { ...formData, tienda_id: tiendaId };

    const action = isCreating ? createClient : (data: any) => updateClient(selectedClient!.id, data);
    const result = await action(finalData);
    
    if (result.error) {
      toast({ variant: 'destructive', title: `Error al ${isCreating ? 'crear' : 'actualizar'}`, description: result.error });
    } else {
      toast({ title: 'Éxito', description: `Cliente ${isCreating ? 'creado' : 'actualizado'} correctamente.` });
      setIsModalOpen(false);
      refreshClients(tiendaId);
    }
  };

  const handleDelete = async (id: number) => {
    const result = await deleteClient(id);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error al Eliminar', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Cliente eliminado correctamente.' });
      const tiendaId = currentUser?.role === 'Administrador' ? undefined : currentUser?.tienda_id;
      refreshClients(tiendaId);
    }
  };

  const filteredClients = useMemo(() => {
    setCurrentPage(1); 
    if (!searchTerm) {
      return clients;
    }
    return clients.filter(client => {
      const value = client[searchColumn];
      return String(value).toLowerCase().includes(searchTerm.toLowerCase());
    });
  }, [clients, searchTerm, searchColumn]);

  const paginatedClients = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredClients.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredClients, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredClients.length / itemsPerPage);
  
  const searchColumnLabels: Record<keyof Omit<Client, 'id'>, string> = {
    name: 'Nombre',
    num_doc: 'Num. Documento',
    code: 'Código',
    email: 'Correo',
    phone: 'Teléfono',
    address: 'Dirección',
    ubigeo: 'Ubigeo',
    tienda_id: 'Tienda'
  }

  const handleSearchColumnChange = (column: keyof Omit<Client, 'id'>) => {
    setSearchColumn(column as any);
    setSearchTerm('');
  };

  return (
    <>
      <div className="flex flex-col gap-6 p-4 md:p-8">
        <header>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/app/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Clientes</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-start justify-between mt-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>
              <p className="text-muted-foreground">Gestiona tu base de datos global de clientes.</p>
            </div>
            <Button onClick={handleCreate}>
              <PlusCircle className="h-4 w-4 mr-2"/>
              Nuevo Cliente
            </Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
              <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
                <Input 
                  placeholder={`Buscar por ${searchColumnLabels[searchColumn as keyof typeof searchColumnLabels]}...`}
                  className="w-full sm:max-w-xs"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full sm:w-auto justify-between">
                      <span>{searchColumnLabels[searchColumn as keyof typeof searchColumnLabels]}</span>
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('name')}>Nombre</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('num_doc')}>Num. Documento</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('code')}>Código</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('email')}>Correo</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleSearchColumnChange('phone')}>Teléfono</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <span className="text-sm text-muted-foreground">Mostrar:</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      {itemsPerPage} <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    {[10, 20, 50].map(size => (
                      <DropdownMenuItem key={size} onSelect={() => setItemsPerPage(size)}>
                        {size}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-900 hover:bg-slate-800">
                    <TableHead className="text-white">CÓDIGO</TableHead>
                    <TableHead className="text-white">NUM. DOCUMENTO</TableHead>
                    <TableHead className="text-white">NOMBRE</TableHead>
                    <TableHead className="text-white">CORREO</TableHead>
                    <TableHead className="text-white">TELÉFONO</TableHead>
                    <TableHead className="text-white">DIRECCIÓN</TableHead>
                    <TableHead className="text-center text-white">ACCIONES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Cargando clientes...</p>
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center text-destructive">
                        <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Clientes</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedClients.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center">
                         <div className="flex flex-col items-center gap-2">
                            <Users className="h-8 w-8 text-muted-foreground"/>
                            <p className="font-semibold">
                                {searchTerm ? "No se encontraron clientes" : "No hay clientes registrados"}
                            </p>
                            <p className="text-muted-foreground text-sm">
                                {searchTerm ? "Pruebe con otros criterios de búsqueda." : "Haga clic en 'Nuevo Cliente' para empezar."}
                            </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedClients.map((client) => (
                      <TableRow key={client.id}>
                        <TableCell>{client.code}</TableCell>
                        <TableCell>{client.num_doc}</TableCell>
                        <TableCell className="font-medium">{client.name}</TableCell>
                        <TableCell>{client.email || '-'}</TableCell>
                        <TableCell>{client.phone || '-'}</TableCell>
                        <TableCell>{client.address || '-'}</TableCell>
                        <TableCell>
                          <div className="flex gap-2 justify-center">
                             <Button size="icon" variant="outline" onClick={() => handleEdit(client)} title="Editar Cliente">
                              <FilePenLine className="h-4 w-4 text-blue-600" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="destructive" title="Eliminar Cliente">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>¿Está seguro de eliminar?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Esta acción es permanente. Se eliminará el cliente "{client.name}".
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(client.id)}>Eliminar</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {paginatedClients.length > 0 && (
              <div className="flex items-center justify-between pt-6">
                <div className="text-sm text-muted-foreground">
                  Página {currentPage} de {totalPages}. (Total: {filteredClients.length} clientes)
                </div>
                {totalPages > 1 && (
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        href="#"
                        onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.max(1, p - 1)); }}
                        className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={(e) => { e.preventDefault(); setCurrentPage(p => Math.min(totalPages, p + 1)); }}
                        className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[650px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{isCreating ? 'Nuevo Cliente' : 'Editar Cliente'}</DialogTitle>
            <DialogDescription>
                {isCreating ? 'Añade un nuevo cliente a tu base de datos.' : 'Modifica la información del cliente seleccionado.'}
            </DialogDescription>
          </DialogHeader>
          <ClientForm
            client={selectedClient}
            onSave={handleSave}
            onCancel={() => setIsModalOpen(false)}
           />
        </DialogContent>
      </Dialog>
    </>
  );
}
