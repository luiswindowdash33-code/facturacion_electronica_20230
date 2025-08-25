
'use client';

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { FilePenLine, Trash2 } from "lucide-react";
import { UserForm } from "@/components/users/user-form";
import { useToast } from "@/hooks/use-toast";

const initialUsers = [
  { id: '1', name: 'Admin Principal', username: 'admin', role: 'Administrador', password: 'admin' },
  { id: '2', name: 'Laura Ventas', username: 'lventas', role: 'Colaborador', password: '123' },
];

const USERS_STORAGE_KEY = 'facturapro_users';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';


export default function UsersPage() {
  const { toast } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [userToDelete, setUserToDelete] = useState<any>(null);
  const [activeUserRole, setActiveUserRole] = useState<string | null>(null);

  const isAdministrator = activeUserRole === 'Administrador';
  
  useEffect(() => {
    try {
      const storedUsers = localStorage.getItem(USERS_STORAGE_KEY);
      if (storedUsers) {
        setUsers(JSON.parse(storedUsers));
      } else {
        setUsers(initialUsers);
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(initialUsers));
      }

      const activeUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      if (activeUser) {
        setActiveUserRole(JSON.parse(activeUser).role);
      }
    } catch (error) {
      console.error("Failed to process user data from localStorage", error);
      setUsers(initialUsers);
    }
  }, []);

  const updateUsersAndStorage = (newUsers: any[]) => {
    setUsers(newUsers);
    if (typeof window !== 'undefined') {
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(newUsers));
    }
  };


  const handleOpenModal = (user: any = null) => {
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setSelectedUser(null);
    setIsModalOpen(false);
  }

  const handleSaveUser = (userData: any) => {
    let newUsers;
    if (userData.id) {
      // Edit existing user
      newUsers = users.map(u => u.id === userData.id ? { ...u, ...userData } : u);
      toast({ title: "Usuario actualizado", description: `Se ha actualizado la información de ${userData.name}.` });
    } else {
      // Create new user
      const newUser = { ...userData, id: String(Date.now()) };
      newUsers = [...users, newUser];
      toast({ title: "Usuario creado", description: `Se ha creado el usuario ${userData.name}.` });
    }
    updateUsersAndStorage(newUsers);
    handleCloseModal();
  };

 const confirmDeleteUser = () => {
    if (userToDelete) {
      const newUsers = users.filter((u) => u.id !== userToDelete.id);
      updateUsersAndStorage(newUsers);
      toast({
        variant: "destructive",
        title: "Usuario eliminado",
        description: `El usuario ${userToDelete.name} ha sido eliminado.`,
      });
      setUserToDelete(null); 
    }
  };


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
            <Button onClick={() => handleOpenModal()} disabled={!isAdministrator}>Nuevo Usuario</Button>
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
                {users.map((user) => (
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
                        <Button size="icon" variant="outline" onClick={() => handleOpenModal(user)} disabled={!isAdministrator}>
                          <FilePenLine className="h-4 w-4" />
                        </Button>
                         <Button size="icon" variant="destructive" onClick={() => setUserToDelete(user)} disabled={!isAdministrator}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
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
      <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
            <AlertDialogTitle>¿Estás absolutamente seguro?</AlertDialogTitle>
            <AlertDialogDescription>
                Esta acción no se puede deshacer. Esto eliminará permanentemente al usuario <span className='font-bold'>{userToDelete?.name}</span> y borrará sus datos de nuestros servidores.
            </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setUserToDelete(null)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteUser}>
                Confirmar
            </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
