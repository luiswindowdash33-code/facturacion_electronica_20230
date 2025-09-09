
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
import { revalidatePath } from "next/cache";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { toast } = useToast();

  const getUsers = async () => {
    try {
        const { data, error } = await supabaseClient.from('users').select('*').order('id');
        if (error) {
            console.error("Error fetching users:", error.message);
            // Return empty array to prevent page crash if table is not accessible
            return { data: [], error: error.message };
        }
        return { data: data || [] };
    } catch (e: any) {
        console.error("Error in getUsers:", e.message);
        return { data: [], error: e.message };
    }
  }

  const saveUser = async (userData: any, id?: number) => {
    try {
        const { name, username, role, password } = userData;
        
        if (id) {
            // UPDATE existing user
            const dataToUpdate: any = { name, username, role };
            if (password && password.trim().length > 0) {
                dataToUpdate.password = password;
            }

            const { error } = await supabaseClient
                .from('users')
                .update(dataToUpdate)
                .eq('id', id);

            if (error) {
                console.error("Error updating user:", error);
                 if (error.message.includes('violates row-level security policy')) {
                     return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
                }
                return { error: `Error de base de datos: ${error.message}.` };
            }
        } else {
            // CREATE new user
            if (!password || password.trim().length === 0) {
                return { error: 'La contraseña es obligatoria para nuevos usuarios.' };
            }
            
            const dataToInsert = { name, username, role, password };

            const { error } = await supabaseClient
                .from('users')
                .insert([dataToInsert]);
            
            if (error) {
                console.error("Error inserting user:", error);
                if (error.message.includes('violates row-level security policy')) {
                     return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
                }
                return { error: `Error de base de datos: ${error.message}.` };
            }
        }

        return { success: true };

    } catch(e: any) {
        console.error("Server-side error in saveUser:", e.message);
        return { error: `Error de servidor: ${e.message}.` };
    }
  }

  const deleteUser = async (id: number) => {
      try {
          const { error } = await supabaseClient.from('users').delete().eq('id', id);
          if (error) {
              console.error("Error deleting user:", error);
               if (error.message.includes('violates row-level security policy')) {
                   return { error: `Error de base de datos: new row violates row-level security policy for table "users". Verifique los permisos (RLS).` };
              }
              return { error: `Error de base de datos: ${error.message}.` };
          }

          return { success: true };
      } catch (e: any) {
          console.error("Error in deleteUser:", e.message);
          return { error: `Error de servidor: ${e.message}.` };
      }
  }


  useEffect(() => {
    if (typeof window !== 'undefined') {
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        if (storedUser) {
            setCurrentUser(JSON.parse(storedUser));
        }
    }
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    const { data, error } = await getUsers();
    if (error) {
        toast({ variant: 'destructive', title: 'Error', description: `No se pudieron cargar los usuarios: ${error}` });
    } else {
        setUsers(data || []);
    }
    setLoading(false);
  };

  const handleOpenModal = (user: any = null) => {
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setSelectedUser(null);
    setIsModalOpen(false);
  }

  const handleSaveUser = async (userData: any) => {
    const result = await saveUser(userData, selectedUser?.id);
    if (result.error) {
        toast({ variant: 'destructive', title: 'Error', description: `No se pudo guardar el usuario: ${result.error}` });
    } else {
        toast({ title: 'Éxito', description: 'Usuario guardado correctamente.' });
        fetchUsers();
    }
    handleCloseModal();
  };

  const handleDeleteUser = async (id: number) => {
      const result = await deleteUser(id);
      if (result.error) {
          toast({ variant: 'destructive', title: 'Error', description: `No se pudo eliminar el usuario: ${result.error}` });
      } else {
          toast({ title: 'Éxito', description: 'Usuario eliminado.' });
          fetchUsers();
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
                        <TableCell colSpan={4} className="h-24 text-center">
                           <p>No hay usuarios registrados. Cree el primer usuario administrador.</p>
                           <Button className="mt-4" onClick={() => handleOpenModal()}>Crear Administrador</Button>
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
