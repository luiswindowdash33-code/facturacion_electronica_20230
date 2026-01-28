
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
        {/* El contenido del Sheet ahora es la página completa del menú */}
        <SheetContent side="left" className="p-0 w-full max-w-full sm:max-w-full [&>button]:-right-full">
           <SheetHeader>
            <SheetTitle className="sr-only">Menú Principal</SheetTitle>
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
        <Button onClick={() => router.push('/app/dashboard')}>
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

  const isPosPage = pathname === '/app/pos';

  useEffect(() => {
    // Theme management
    const theme = localStorage.getItem('theme');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    }

    setIsClient(true);
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
      const user = JSON.parse(storedUser);
      setCurrentUser(user);
      
      if(user.tienda_id && user.empresas?.serie_prefijo) {
        localStorage.setItem('activeBranchId', user.tienda_id);
        localStorage.setItem('activeBranchPrefix', user.empresas.serie_prefijo);
      } else if (user.role === 'Administrador') {
        localStorage.removeItem('activeBranchId');
        localStorage.removeItem('activeBranchPrefix');
      }

    } else {
      // Allow access to the user creation page even if not logged in
      if (pathname !== '/app/users') {
        router.push('/login');
      }
    }
  }, [router, pathname]);

  const isAdminPage = ['/app/users', '/app/empresas', '/app/empresas/sucursales', '/app/empresas/configuracion-sunat'].includes(pathname);
  
  // If a user is logged in, check their role. If not, allow access only if it's the user creation page.
  const hasAccess = currentUser ? (currentUser.role === 'Administrador' || !isAdminPage) : pathname === '/app/users';

  if (!isClient) {
    return null;
  }
  
  // Don't render anything if we are redirecting, unless it's the user creation page.
  if (!currentUser && pathname !== '/app/users') {
    return null;
  }
  
  if (isPosPage) {
    return (
      <div className="min-h-screen w-full bg-muted/40">
        {hasAccess ? children : <AccessDenied />}
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-muted/40">
      <div className="hidden md:block md:fixed md:top-0 md:left-0 md:h-full md:w-[220px] lg:w-[280px]">
        <AppSidebar />
      </div>
      <div className="md:ml-[220px] lg:ml-[280px] flex flex-col min-h-screen">
        <MobileHeader onSidebarToggle={() => setSheetOpen(!isSheetOpen)} isSheetOpen={isSheetOpen} setSheetOpen={setSheetOpen} />
        <main className="flex-1 flex flex-col gap-4">
          <div className="flex-1">
            {hasAccess ? children : <AccessDenied />}
          </div>
        </main>
      </div>
    </div>
  );
}
    