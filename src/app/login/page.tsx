
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Gem, Loader2, AlertTriangle, UserPlus, User, Lock, HelpCircle } from 'lucide-react';
import { loginUser, checkIfUsersExist } from '@/app/app/users/actions';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import placeholders from '@/app/lib/placeholder-images.json';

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
        <div className="flex items-center justify-center min-h-screen bg-white">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col relative bg-slate-50">
      {/* Header Bar */}
      <header className="absolute top-0 w-full z-20 flex items-center justify-between p-6 px-10">
        <div className="flex items-center gap-3">
          <div className="bg-white/90 p-2 rounded-xl shadow-lg backdrop-blur-sm">
            <Gem className="h-8 w-8 text-primary" />
          </div>
          <span className="text-white font-bold text-2xl tracking-tight hidden sm:block">
            FacturaPro33
          </span>
        </div>
        <div className="flex items-center gap-2 text-white/90 hover:text-white transition-colors cursor-pointer group">
          <span className="text-sm font-medium">Ayuda del sistema</span>
          <HelpCircle className="h-6 w-6 group-hover:rotate-12 transition-transform" />
        </div>
      </header>

      {/* Hero Section */}
      <div className="h-[60vh] w-full relative flex flex-col items-center justify-center text-center px-4 overflow-hidden">
        <Image
          src={placeholders.loginBackground.url}
          alt={placeholders.loginBackground.alt}
          fill
          priority
          className="object-cover"
          data-ai-hint={placeholders.loginBackground.hint}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-900/80 via-purple-900/70 to-transparent" />
        
        <div className="relative z-10 max-w-3xl space-y-4 -mt-24">
          <p className="text-white/80 font-bold tracking-widest text-sm uppercase">¡Bienvenido!</p>
          <div className="flex flex-col items-center gap-2">
            <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md mb-2">
              <FileText className="h-10 w-10 text-white" />
            </div>
            <h1 className="text-white font-black text-4xl md:text-6xl tracking-tighter uppercase">
              SISTEMA DE FACTURACIÓN
            </h1>
          </div>
          <p className="text-white/90 text-lg md:text-xl font-medium max-w-2xl mx-auto leading-relaxed">
            Gestione sus comprobantes electrónicos de forma rápida, segura y desde cualquier lugar.
          </p>
        </div>
      </div>

      {/* Bottom Section with Floating Card */}
      <div className="flex-1 relative flex justify-center bg-white">
        {/* Decorative background lines */}
        <div className="absolute inset-0 opacity-5 pointer-events-none overflow-hidden">
          <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M0 100 C 20 0 50 0 100 100" stroke="currentColor" fill="transparent" strokeWidth="0.5" />
            <path d="M0 90 C 30 10 60 10 100 90" stroke="currentColor" fill="transparent" strokeWidth="0.5" />
            <path d="M0 80 C 40 20 70 20 100 80" stroke="currentColor" fill="transparent" strokeWidth="0.5" />
          </svg>
        </div>

        <div className="absolute -top-32 w-full max-w-md px-4">
          <Card className="shadow-2xl border-none shadow-black/20">
            <form onSubmit={handleLogin}>
              <CardContent className="p-8 space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-2xl font-bold text-slate-800">Iniciar sesión</h2>
                  <p className="text-sm text-slate-500">
                    {noUsersExist ? 'Configura la cuenta de administrador.' : 'Ingresa tus credenciales de acceso'}
                  </p>
                </div>

                <div className="space-y-5">
                  {noUsersExist ? (
                    <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-700 text-center animate-pulse">
                      <p className="font-bold">Acceso Inicial</p>
                      <p className="text-xs mt-1">Crea el primer usuario administrador para comenzar.</p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2 group">
                        <Label htmlFor="username" className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Usuario</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 group-focus-within:text-primary transition-colors" />
                          <Input
                            id="username"
                            type="text"
                            placeholder="Ingrese su usuario"
                            required
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            disabled={!!checkError}
                            className="pl-10 h-12 bg-slate-50 border-slate-200 focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all text-base"
                          />
                        </div>
                      </div>
                      <div className="space-y-2 group">
                        <Label htmlFor="password" className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Contraseña</Label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 group-focus-within:text-primary transition-colors" />
                          <Input
                            id="password"
                            type="password"
                            required
                            placeholder="Ingrese su contraseña"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={!!checkError}
                            className="pl-10 h-12 bg-slate-50 border-slate-200 focus:bg-white focus:ring-4 focus:ring-primary/10 transition-all text-base"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {checkError && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-100 p-4 rounded-xl">
                    <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                    <span>{checkError}</span>
                  </div>
                )}
                
                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-100 p-4 rounded-xl">
                    <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {noUsersExist && !checkError ? (
                  <Button className="w-full h-12 text-lg font-bold shadow-lg shadow-primary/30" type="button" onClick={handleSetup}>
                    <UserPlus className="mr-2 h-5 w-5" />
                    Configurar Administrador
                  </Button>
                ) : (
                  <Button 
                    className="w-full h-12 text-lg font-bold bg-indigo-950 hover:bg-slate-900 shadow-xl shadow-slate-200 transition-all active:scale-95" 
                    type="submit" 
                    disabled={isLoading || !!checkError}
                  >
                    {isLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Ingresar'}
                  </Button>
                )}
              </CardContent>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

function FileText(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  )
}
