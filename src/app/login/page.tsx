
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Gem, Loader2, AlertTriangle, UserPlus } from 'lucide-react';
import { loginUser, checkIfUsersExist } from '@/app/app/users/actions';
import { useToast } from '@/hooks/use-toast';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingUsers, setIsCheckingUsers] = useState(true);
  const [noUsersExist, setNoUsersExist] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  useEffect(() => {
    async function checkFirstRun() {
        setIsCheckingUsers(true);
        setCheckError(null);
        try {
            const result = await checkIfUsersExist();
            if (result.error) {
                setCheckError(result.error);
                setNoUsersExist(false);
            } else {
                setNoUsersExist(!result.data);
            }
        } catch (e: any) {
            setCheckError(e.message || 'Error inesperado al contactar con la base de datos.');
        } finally {
            setIsCheckingUsers(false);
        }
    }
    checkFirstRun();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const result = await loginUser(username, password);
      
      if (result.error || !result.data) {
        throw new Error(result.error || 'Credenciales inválidas.');
      }
      
      localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(result.data));

      toast({
        title: '¡Bienvenido!',
        description: `Has iniciado sesión como ${result.data.name}.`,
      });
      
      router.push('/app/dashboard');

    } catch (err: any) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const handleSetup = () => {
    router.push('/app/users');
  }

  if (isCheckingUsers) {
    return (
        <div className="flex items-center justify-center min-h-screen bg-muted/40">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <form onSubmit={handleLogin}>
          <CardHeader className="text-center">
             <div className="flex items-center gap-2 justify-center mb-4">
                <div className="bg-primary text-primary-foreground rounded-lg p-2">
                    <Gem className="h-6 w-6" />
                </div>
                <span className="font-bold text-2xl tracking-tight">FacturaPro33</span>
            </div>
            <CardTitle className="text-2xl">{noUsersExist ? 'Bienvenido' : 'Iniciar Sesión'}</CardTitle>
            <CardDescription>
              {checkError
                ? 'No se pudo conectar a la base de datos.'
                : noUsersExist 
                  ? 'No se encontraron usuarios. Ingrese para configurar la cuenta de administrador.' 
                  : 'Ingrese sus credenciales para acceder al sistema.'
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
             {noUsersExist ? (
                <div className="p-4 bg-blue-50 border-l-4 border-blue-400 text-blue-700 text-center">
                    <p className="font-semibold">Primeros Pasos</p>
                    <p className="text-sm">Haga clic en el botón de abajo para crear el primer usuario administrador.</p>
                </div>
             ) : (
                <>
                    <div className="space-y-2">
                    <Label htmlFor="username">Usuario</Label>
                    <Input
                        id="username"
                        type="text"
                        placeholder="jperez"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        disabled={!!checkError}
                    />
                    </div>
                    <div className="space-y-2">
                    <Label htmlFor="password">Contraseña</Label>
                    <Input
                        id="password"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={!!checkError}
                    />
                    </div>
                </>
            )}
            {checkError && (
              <div className="flex items-center gap-2 text-sm text-destructive bg-red-50 border border-red-200 p-3 rounded-md">
                <AlertTriangle className="h-4 w-4" />
                <span>{checkError}</span>
              </div>
            )}
            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4" />
                <span>{error}</span>
              </div>
            )}
          </CardContent>
          <CardFooter>
            {noUsersExist && !checkError ? (
                <Button className="w-full" type="button" onClick={handleSetup}>
                    <UserPlus className="mr-2 h-4 w-4" />
                    Configurar Administrador
                </Button>
            ) : (
                <Button className="w-full" type="submit" disabled={isLoading || !!checkError}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Ingresar
                </Button>
            )}
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
