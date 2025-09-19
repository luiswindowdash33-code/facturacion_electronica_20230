
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from "@/components/ui/badge";
import { FilePenLine, Loader2, Trash2, ShieldOff } from "lucide-react";
import { UserForm } from "@/components/users/user-form";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { supabaseClient } from "@/lib/supabaseClient";
import { createUser, updateUser, deleteUser as deleteUserAction } from "./actions";
import type { Branch } from "../empresas/page";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    try {
        const userPromise = supabaseClient.from('users').select('*').order('id');
        const branchPromise = supabaseClient.from('empresas').select('*');

        const [userResult, branchResult] = await Promise.all([userPromise, branchPromise]);

        if (userResult.error) throw new Error(`Usuarios: ${userResult.error.message}`);
        if (branchResult.error) throw new Error(`Sucursales: ${branchResult.error.message}`);
        
        const fetchedUsers = userResult.data || [];
        const fetchedBranches = branchResult.data || [];
        
        setBranches(fetchedBranches);

        // Manually join the data
        const usersWithBranch = fetchedUsers.map(user => {
            const branch = fetchedBranches.find(b => b.id === user.tienda_id);
            return {
                ...user,
                empresas: branch ? { name: branch.name, id: branch.id } : null
            };
        });

        setUsers(usersWithBranch);

    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: `No se pudieron cargar los datos: ${error.message}` });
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
             <Button onClick={() => handleOpenModal()} disabled={!canPerformActions && users.length > 0}>Nuevo Usuario</Button>
          </div>
        </header>
        
        <Card>
          <CardContent className="p-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>NOMBRE</TableHead>
                  <TableHead>USUARIO</TableHead>
                  <TableHead>ROL</TableHead>
                  <TableHead>TIENDA ASIGNADA</TableHead>
                  <TableHead>ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                    <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center">
                            <Loader2 className="mx-auto h-6 w-6 animate-spin" />
                        </TableCell>
                    </TableRow>
                ) : users.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={5} className="h-48 text-center">
                           <h3 className="text-xl font-semibold">¡Bienvenido a FacturaPro!</h3>
                           <p className="text-muted-foreground mt-2">No hay usuarios registrados. Haga clic en "Nuevo Usuario" para crear su cuenta de administrador.</p>
                        </TableCell>
                    </TableRow>
                ) : (
                    users.map((user) => (
                    <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.username}</TableCell>
                        <TableCell>
                        <Badge variant={user.role === 'Administrador' ? 'default' : 'secondary'}>
                            {user.role}
                        </Badge>
                        </TableCell>
                         <TableCell>
                          {user.empresas?.name ? (
                            <Badge variant="outline">{user.empresas.name}</Badge>
                          ) : (
                             <Badge variant="destructive">Sin Asignar</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                        <div className="flex gap-2">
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
                                        Esta acción es permanente y no se puede deshacer. Se eliminará el usuario {user.name}.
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
          </DialogHeader>
          <UserForm 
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
