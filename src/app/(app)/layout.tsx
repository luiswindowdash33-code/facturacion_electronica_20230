
'use client';
import { AppSidebar } from '@/components/app-sidebar';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Gem, PanelLeft, ShieldOff } from 'lucide-react';
import { supabaseClient } from '@/lib/supabaseClient';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

function MobileHeader({ onSidebarToggle, isSheetOpen, setSheetOpen }: { onSidebarToggle: () => void, isSheetOpen: boolean, setSheetOpen: (open: boolean) => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6 md:hidden">
      <Sheet open={isSheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>
          <Button size="icon" variant="outline">
            <PanelLeft className="h-5 w-5" />
            <span className="sr-only">Abrir/cerrar menú</span>
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="sm:max-w-xs p-0">
          <SheetHeader className="p-4 sr-only">
             <SheetTitle>Menú Principal</SheetTitle>
          </SheetHeader>
          <AppSidebar onLinkClick={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex items-center gap-2">
         <div className="bg-primary text-primary-foreground rounded-lg p-1.5">
          <Gem className="h-5 w-5" />
        </div>
        <span className="font-semibold text-lg">FacturaPro33</span>
      </div>
    </header>
  )
}

function AccessDenied() {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center justify-center h-full bg-background">
      <div className="text-center p-8 max-w-md mx-auto">
        <ShieldOff className="h-16 w-16 text-destructive mx-auto mb-4" />
        <h1 className="text-3xl font-bold text-foreground mb-2">Acceso Restringido</h1>
        <p className="text-muted-foreground mb-6">
          No tienes los permisos necesarios para acceder a esta sección. Por favor, contacta a un administrador si crees que esto es un error.
        </p>
        <Button onClick={() => router.push('/dashboard')}>
          Volver al Dashboard
        </Button>
      </div>
    </div>
  );
}


export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [isClient, setIsClient] = useState(false);
  const [isSheetOpen, setSheetOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setIsClient(true);
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
      const user = JSON.parse(storedUser);
      setCurrentUser(user);
      
      // Store active branch ID and prefix for global access
      if(user.tienda_id && user.empresas?.serie_prefijo) {
        localStorage.setItem('activeBranchId', user.tienda_id);
        localStorage.setItem('activeBranchPrefix', user.empresas.serie_prefijo);
      } else if (user.role === 'Administrador') {
        // For admin, clear any previous branch info.
        localStorage.removeItem('activeBranchId');
        localStorage.removeItem('activeBranchPrefix');
      }

    } else {
      router.push('/login');
    }
  }, [router]);

  const isAdminPage = ['/users', '/empresas'].includes(pathname);
  const hasAccess = currentUser?.role === 'Administrador' || !isAdminPage;

  if (!isClient) {
    return null; // O un esqueleto de carga
  }
  
  if (!currentUser) {
    return null; // O un esqueleto de carga mientras se redirige
  }

  return (
    <div className="flex h-screen overflow-hidden bg-muted/40">
        <>
          <div className="hidden md:block">
            <AppSidebar />
          </div>
          <div className="flex flex-col flex-1 w-full">
            <MobileHeader onSidebarToggle={() => setSheetOpen(!isSheetOpen)} isSheetOpen={isSheetOpen} setSheetOpen={setSheetOpen} />
            <main className="flex-1 overflow-auto">
              {hasAccess ? children : <AccessDenied />}
            </main>
          </div>
        </>
    </div>
  );
}
