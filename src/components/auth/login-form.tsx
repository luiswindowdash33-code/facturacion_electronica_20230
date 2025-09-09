
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Gem, Loader2, TriangleAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabaseClient } from '@/lib/supabaseClient';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    // Temporary Bypass for initial setup
    if (username === 'admin' && password === 'admin') {
      const tempAdmin = {
        id: 0,
        name: 'Usuario Admin Temporal',
        username: 'admin',
        role: 'Administrador'
      };
      if (typeof window !== 'undefined') {
          localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(tempAdmin));
      }
      toast({
          title: `¡Bienvenido, Admin!`,
          description: `Has iniciado sesión temporalmente para configurar el sistema.`,
      });
      router.push('/users');
      return;
    }

    // Real authentication against Supabase
    try {
        const { data: user, error: fetchError } = await supabaseClient
            .from('users')
            .select('*')
            .eq('username', username)
            .eq('password', password)
            .single();

        if (fetchError || !user) {
            setError('Credenciales inválidas. Por favor, inténtelo de nuevo.');
            setIsLoading(false);
            return;
        }

        if (typeof window !== 'undefined') {
            localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(user));
        }

        toast({
            title: `¡Bienvenido, ${user.name}!`,
            description: `Has iniciado sesión como ${user.role}.`,
        });

        router.push('/dashboard');

    } catch (err: any) {
        setError('Ocurrió un error inesperado al iniciar sesión.');
        console.error(err);
    } finally {
        setIsLoading(false);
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
        {error && (
            <Alert variant="destructive" className="mb-4">
                <TriangleAlert className="h-4 w-4" />
                <AlertTitle>Error de Acceso</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
            </Alert>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Usuario</Label>
            <Input id="username" type="text" placeholder="admin" required value={username} onChange={(e) => setUsername(e.target.value)} disabled={isLoading} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" placeholder="••••••••" required value={password} onChange={(e) => setPassword(e.target.value)} disabled={isLoading} />
          </div>
          <Button type="submit" className="w-full !mt-6" disabled={isLoading}>
            {isLoading ? <Loader2 className="animate-spin" /> : 'Ingresar'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
