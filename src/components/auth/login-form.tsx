
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Gem, Terminal } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const USERS_STORAGE_KEY = 'facturapro_users';
const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

const initialUsers = [
  { id: '1', name: 'Admin Principal', username: 'admin', role: 'Administrador', password: 'admin' },
  { id: '2', name: 'Laura Ventas', username: 'lventas', role: 'Colaborador', password: '123' },
];

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    try {
      const storedUsers = localStorage.getItem(USERS_STORAGE_KEY);
      const users = storedUsers ? JSON.parse(storedUsers) : initialUsers;
      
      // Ensure initial users are in storage if it's empty
      if (!storedUsers) {
          localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(initialUsers));
      }

      const foundUser = users.find(
        (user: any) => user.username === username && user.password === password
      );

      if (foundUser) {
        localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(foundUser));
        toast({
          title: `Bienvenido, ${foundUser.name}!`,
          description: `Has iniciado sesión como ${foundUser.role}.`,
        });
        router.push('/dashboard');
      } else {
        setError('El nombre de usuario o la contraseña son incorrectos.');
      }
    } catch (e) {
        console.error("Login error:", e);
        setError('Ha ocurrido un error al intentar iniciar sesión.');
    }
  };

  return (
    <Card className="w-full max-w-sm shadow-2xl">
      <CardHeader className="text-center">
        <div className="mb-4 flex justify-center">
          <div className="bg-primary text-primary-foreground rounded-full p-3">
             <Gem className="h-8 w-8" />
          </div>
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">FacturaPro</CardTitle>
        <CardDescription>
          Bienvenido. Inicia sesión para continuar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <Terminal className="h-4 w-4" />
              <AlertTitle>Error de Autenticación</AlertTitle>
              <AlertDescription>
                {error}
              </AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="username">Usuario</Label>
            <Input id="username" type="text" placeholder="tu_usuario" required value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" placeholder="••••••••" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full !mt-6">
            Ingresar
          </Button>
           <div className="pt-4 text-center text-xs text-muted-foreground">
             <p>Admin: admin / admin</p>
             <p>Colaborador: lventas / 123</p>
           </div>
        </form>
      </CardContent>
    </Card>
  );
}
