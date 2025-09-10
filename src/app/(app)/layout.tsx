
'use client';
import { AppSidebar } from '@/components/app-sidebar';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Gem, PanelLeft } from 'lucide-react';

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
          <SheetHeader className="p-4">
             <SheetTitle className="sr-only">Menú Principal</SheetTitle>
          </SheetHeader>
          <AppSidebar onLinkClick={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex items-center gap-2">
         <div className="bg-primary text-primary-foreground rounded-lg p-1.5">
          <Gem className="h-5 w-5" />
        </div>
        <span className="font-semibold text-lg">FacturaPro</span>
      </div>
    </header>
  )
}


export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showSidebar, setShowSidebar] = useState(false);
  const [isSheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    // This effect handles the logic for showing the main desktop sidebar
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    setShowSidebar(!!storedUser);

    if (!storedUser && pathname !== '/users') {
        setShowSidebar(true);
    } else if (storedUser) {
        setShowSidebar(true);
    }
  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-muted/40">
      <div className="hidden md:block">
        <AppSidebar />
      </div>
      <div className="flex flex-col flex-1">
        <MobileHeader onSidebarToggle={() => setSheetOpen(!isSheetOpen)} isSheetOpen={isSheetOpen} setSheetOpen={setSheetOpen} />
        <main className="flex-1 overflow-auto">
          <div className="p-4 sm:px-6 sm:py-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
