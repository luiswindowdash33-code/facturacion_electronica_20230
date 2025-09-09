
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from "@/components/ui/badge";
import { FilePenLine, Loader2, Trash2, TriangleAlert } from "lucide-react";
import { UserForm } from "@/components/users/user-form";
import { getUsers, saveUser, deleteUser } from "./actions";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { toast } = useToast();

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
        toast({ variant: 'destructive', title: 'Error', description: 'No se pudieron cargar los usuarios.' });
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
  
  if (currentUser?.role !== 'Administrador') {
    return (
        <div className="flex flex-col gap-8 p-4 md:p-8 h-full items-center justify-center">
            <Card className="w-full max-w-md p-8 text-center shadow-lg">
                <TriangleAlert className="mx-auto h-16 w-16 text-yellow-500 mb-4" />
                <h1 className="text-2xl font-bold tracking-tight">Acceso Denegado</h1>
                <p className="text-muted-foreground mt-2">
                    No tienes los permisos necesarios para gestionar usuarios. Por favor, contacta a un administrador.
                </p>
                <Button onClick={() => window.history.back()} className="mt-6">
                    Volver
                </Button>
            </Card>
        </div>
    );
  }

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
            <Button onClick={() => handleOpenModal()}>Nuevo Usuario</Button>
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
                            <Button size="icon" variant="outline" onClick={() => handleOpenModal(user)}>
                            <FilePenLine className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button size="icon" variant="destructive" disabled={user.id === currentUser.id}>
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
      <Dialog open={isModalOpen} onOpenChange={handleCloseModal}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>{selectedUser ? 'Editar Usuario' : 'Nuevo Usuario'}</DialogTitle>
          </DialogHeader>
          <UserForm 
            user={selectedUser} 
            onSave={handleSaveUser} 
            onCancel={handleCloseModal}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
