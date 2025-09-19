
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Badge } from "@/components/ui/badge";
import { FilePenLine, Loader2, Trash2, AlertTriangle, PlusCircle, Users } from "lucide-react";
import { UserForm } from "@/components/users/user-form";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { supabaseClient } from "@/lib/supabaseClient";
import { createUser, updateUser, deleteUser as deleteUserAction } from "./actions";
import type { Branch } from "../empresas/page";
import { cn } from "@/lib/utils";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const userPromise = supabaseClient.from('users').select('*').order('id');
      const branchPromise = supabaseClient.from('empresas').select('*');

      const [userResult, branchResult] = await Promise.all([userPromise, branchPromise]);

      if (userResult.error) throw new Error(`Usuarios: ${userResult.error.message}`);
      if (branchResult.error) throw new Error(`Sucursales: ${branchResult.error.message}`);
      
      const branchesData = branchResult.data || [];
      const usersData = (userResult.data || []).map(user => {
          const branch = branchesData.find(b => b.id === user.tienda_id);
          return {
              ...user,
              empresas: branch ? { id: branch.id, name: branch.name } : null
          };
      });

      setUsers(usersData);
      setBranches(branchesData);

    } catch (error: any) {
        setError(`No se pudieron cargar los datos: ${error.message}`);
        toast({ variant: 'destructive', title: 'Error de Carga', description: `No se pudieron cargar los datos: ${error.message}` });
    } finally {
        setLoading(false);
    }
  };
  
  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
        setCurrentUser(JSON.parse(storedUser));
    }
    fetchData();
  }, []);


  const handleOpenModal = (user: any = null) => {
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setSelectedUser(null);
    setIsModalOpen(false);
  }

  const handleSaveUser = async (userData: any) => {
    let result;
    if (selectedUser?.id) {
        result = await updateUser(selectedUser.id, userData);
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Actualizar', description: `Error: ${result.error}` });
        } else {
            toast({ title: 'Éxito', description: 'Usuario actualizado correctamente.' });
            fetchData();
            handleCloseModal();
        }
    } else {
        result = await createUser(userData);
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Crear', description: `Error: ${result.error}` });
        } else {
            toast({ title: 'Éxito', description: 'Usuario creado correctamente.' });
            fetchData();
            handleCloseModal();
        }
    }
  };

  const handleDeleteUser = async (id: number) => {
      const result = await deleteUserAction(id);
      if (result.error) {
          toast({ variant: 'destructive', title: 'Error', description: `No se pudo eliminar el usuario: ${result.error}` });
      } else {
          toast({ title: 'Éxito', description: 'Usuario eliminado.' });
          fetchData();
      }
  }
  
  const canPerformActions = currentUser?.role === 'Administrador';

  return (
    <>
      <div className="flex flex-col gap-4 p-4 md:p-8">
        <header>
           <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/dashboard">Dashboard</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Usuarios</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center justify-between mt-4">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Usuarios</h1>
                <p className="text-muted-foreground">Gestión de usuarios, roles y asignación de tiendas.</p>
            </div>
             <Button onClick={() => handleOpenModal()} disabled={!canPerformActions && users.length > 0}>
                <PlusCircle className="h-4 w-4 mr-2"/>
                Nuevo Usuario
             </Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800">
                <TableRow>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">NOMBRE</TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">USUARIO</TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">ROL</TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">TIENDA ASIGNADA</TableHead>
                  <TableHead className="px-6 py-3 text-center text-xs font-medium text-muted-foreground uppercase tracking-wider">ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                    <TableRow>
                        <TableCell colSpan={5} className="h-48 text-center">
                            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                            <p className="mt-2 text-muted-foreground">Cargando usuarios...</p>
                        </TableCell>
                    </TableRow>
                ) : error ? (
                   <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-destructive">
                         <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8"/>
                            <p className="font-semibold">Error al Cargar Usuarios</p>
                            <p className="text-sm text-muted-foreground">{error}</p>
                          </div>
                      </TableCell>
                    </TableRow>
                ) : users.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={5} className="h-48 text-center">
                           <div className="flex flex-col items-center gap-2">
                                <Users className="h-8 w-8 text-muted-foreground"/>
                                <p className="font-semibold">No hay usuarios registrados</p>
                                <p className="text-muted-foreground text-sm">Haga clic en 'Nuevo Usuario' para crear el administrador.</p>
                            </div>
                        </TableCell>
                    </TableRow>
                ) : (
                    users.map((user) => (
                    <TableRow key={user.id}>
                        <TableCell className="px-6 py-4 whitespace-nowrap font-medium">{user.name}</TableCell>
                        <TableCell className="px-6 py-4 whitespace-nowrap">{user.username}</TableCell>
                        <TableCell className="px-6 py-4 whitespace-nowrap">
                        <Badge variant="secondary" className={cn(
                            "text-white",
                            user.role === 'Administrador' ? 'bg-green-600' : 'bg-blue-600'
                          )}>
                            {user.role}
                        </Badge>
                        </TableCell>
                         <TableCell className="px-6 py-4 whitespace-nowrap">
                          {user.empresas?.name ? (
                            <Badge variant="outline">{user.empresas.name}</Badge>
                          ) : user.role === 'Administrador' ? (
                            <Badge variant="outline">Todas las tiendas</Badge>
                          ): (
                             <Badge variant="destructive">Sin Asignar</Badge>
                          )}
                        </TableCell>
                        <TableCell className="px-6 py-4 whitespace-nowrap">
                        <div className="flex gap-2 justify-center">
                            <Button size="icon" variant="outline" onClick={() => handleOpenModal(user)} disabled={!canPerformActions}>
                                <FilePenLine className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button size="icon" variant="destructive" disabled={!canPerformActions || user.id === currentUser?.id}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                    <AlertDialogTitle>¿Estás seguro?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Esta acción es permanente y no se puede deshacer. Se eliminará el usuario "{user.name}".
                                    </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDeleteUser(user.id)}>Eliminar</AlertDialogAction>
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
          </CardContent>
        </Card>
      </div>
      <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if(!isOpen) handleCloseModal() }}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>{selectedUser ? 'Editar Usuario' : (users.length === 0 ? 'Crear Administrador' : 'Nuevo Usuario')}</DialogTitle>
             <DialogDescription>
                {selectedUser ? 'Modifica los datos del usuario.' : 'Añade un nuevo usuario al sistema.'}
            </DialogDescription>
          </DialogHeader>
          <UserForm 
            key={selectedUser ? `edit-${selectedUser.id}`: 'create'}
            user={selectedUser} 
            onSave={handleSaveUser} 
            onCancel={handleCloseModal}
            isFirstUser={users.length === 0}
            branches={branches}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
