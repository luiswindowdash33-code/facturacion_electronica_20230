
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from "@/components/ui/badge";
import { FilePenLine, Loader2, Trash2 } from "lucide-react";
import { UserForm } from "@/components/users/user-form";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { supabaseClient } from "@/lib/supabaseClient";
import { createUser } from "./actions";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { toast } = useToast();

  const fetchUsers = async () => {
    setLoading(true);
    const { data, error } = await supabaseClient.from('users').select('*').order('id');
    if (error) {
        toast({ variant: 'destructive', title: 'Error', description: `No se pudieron cargar los usuarios: ${error.message}` });
        setUsers([]);
    } else {
        setUsers(data || []);
    }
    setLoading(false);
    return data || [];
  };
  
  useEffect(() => {
    const initializeUserSession = async () => {
        const userList = await fetchUsers();
        if (typeof window !== 'undefined') {
            let activeUser = null;
            const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);

            if (storedUser) {
                activeUser = JSON.parse(storedUser);
            } else if (userList.length > 0) {
                // If no user is in local storage, automatically "log in" with the first user from the DB.
                activeUser = userList[0];
                localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(activeUser));
            }
            setCurrentUser(activeUser);
        }
    };
    initializeUserSession();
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
    if (!userData.name || !userData.username) {
        toast({ variant: 'destructive', title: 'Error de Validación', description: 'Nombre y usuario son obligatorios.'});
        return;
    }

    if (selectedUser?.id) {
        // UPDATE LOGIC
        const dataToUpdate: any = { 
            name: userData.name, 
            username: userData.username, 
            role: userData.role 
        };
        
        if (userData.password && userData.password.trim().length > 0) {
            dataToUpdate.password = userData.password; // Hash password on server if needed
        }

        const { error } = await supabaseClient
            .from('users')
            .update(dataToUpdate)
            .eq('id', selectedUser.id);
        
        if (error) {
            toast({ variant: 'destructive', title: 'Error al Actualizar', description: `Error: ${error.message}` });
        } else {
            toast({ title: 'Éxito', description: 'Usuario actualizado correctamente.' });
            fetchUsers();
            handleCloseModal();
        }
    } else {
        // CREATE LOGIC
        if (!userData.password || userData.password.trim().length === 0) {
            toast({ variant: 'destructive', title: 'Error de Validación', description: 'La contraseña es obligatoria para nuevos usuarios.'});
            return;
        }

        const result = await createUser(userData);
            
        if (result.error) {
            toast({ variant: 'destructive', title: 'Error al Guardar', description: `Error: ${result.error}` });
        } else {
            toast({ title: 'Éxito', description: 'Usuario creado correctamente.' });
            const userList = await fetchUsers();
            // If this is the very first user, set them as the active user.
            if (userList.length === 1) {
                localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(userList[0]));
                setCurrentUser(userList[0]);
            }
            handleCloseModal();
        }
    }
  };

  const handleDeleteUser = async (id: number) => {
      const { error } = await supabaseClient.from('users').delete().eq('id', id);
      if (error) {
          toast({ variant: 'destructive', title: 'Error', description: `No se pudo eliminar el usuario: ${error.message}` });
      } else {
          toast({ title: 'Éxito', description: 'Usuario eliminado.' });
          fetchUsers();
      }
  }
  
  // Only an Admin can perform actions.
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
                <p className="text-muted-foreground">Gestión de usuarios y roles del sistema.</p>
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
                  <TableHead>ACCIONES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                    <TableRow>
                        <TableCell colSpan={4} className="h-24 text-center">
                            <Loader2 className="mx-auto h-6 w-6 animate-spin" />
                        </TableCell>
                    </TableRow>
                ) : users.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={4} className="h-48 text-center">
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
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
