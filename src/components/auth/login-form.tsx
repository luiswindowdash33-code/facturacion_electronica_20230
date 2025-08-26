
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

const initialUsers = [
  { id: '1', name: 'Usuario Administrador', username: 'admin', role: 'Administrador', password: 'admin' },
  { id: '2', name: 'Usuario Colaborador', username: 'demo', role: 'Colaborador', password: '123' },
];

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    toast({
      title: `Bienvenido, Usuario!`,
      description: `Has iniciado sesión.`,
    });
    router.push('/dashboard');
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
          <div className="space-y-2">
            <Label htmlFor="username">Usuario</Label>
            <Input id="username" type="text" placeholder="admin" required value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" placeholder="••••••••" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full !mt-6">
            Ingresar
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
