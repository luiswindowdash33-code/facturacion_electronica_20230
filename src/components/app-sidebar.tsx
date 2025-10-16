
'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NAV_LINKS } from '@/lib/constants';
import { Gem, LogOut, Moon, ChevronDown, UserCog, Briefcase, AreaChart, LayoutDashboard } from 'lucide-react';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { Card, CardContent } from './ui/card';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface AppSidebarProps {
  onLinkClick?: () => void;
}

const iconMapping: { [key: string]: React.ElementType } = {
  '/dashboard': LayoutDashboard,
  '/dashboard-pro': LayoutDashboard,
  '/invoices': NAV_LINKS.find(l => l.href === '/invoices')?.icon,
  '/products': NAV_LINKS.find(l => l.href === '/products')?.icon,
  '/reports': AreaChart,
  '/clients': NAV_LINKS.find(l => l.href === '/clients')?.icon,
  '/empresas': Briefcase,
  '/users': UserCog,
};

const iconColors: { [key: string]: string } = {
  '/dashboard': 'text-sky-500',
  '/dashboard-pro': 'text-indigo-500',
  '/invoices': 'text-blue-500',
  '/products': 'text-amber-500',
  '/reports': 'text-fuchsia-500',
  '/clients': 'text-teal-500',
  '/empresas': 'text-rose-500',
  '/users': 'text-slate-500',
};

export function AppSidebar({ onLinkClick }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    }
    
    const parentPath = `/${pathname.split('/')[1]}`;
    if(NAV_LINKS.some(link => link.href === parentPath && link.subLinks)) {
      setOpenMenu(parentPath);
    }
  }, [pathname]);

  const handleLogout = () => {
    localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
    if (onLinkClick) onLinkClick();
    router.push('/login');
  };

  const handleLinkClick = (href: string) => {
    if (onLinkClick) {
      onLinkClick();
    }
    router.push(href);
  }

  // --- RENDERIZADO PARA PANTALLAS GRANDES ---
  const DesktopSidebar = () => (
    <Sidebar className="hidden md:flex">
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground rounded-lg p-1.5">
            <Gem className="h-5 w-5" />
          </div>
          <span className="font-semibold text-lg">FacturaPro33</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu className="gap-4 mt-8">
            {NAV_LINKS.map((link) => {
               if (currentUser?.role !== 'Administrador' && (link.href === '/users' || link.href === '/empresas')) {
                    return null;
                }
            
            return link.subLinks ? (
                <Collapsible key={link.href} open={openMenu === link.href} onOpenChange={() => setOpenMenu(openMenu === link.href ? null : link.href)}>
                <CollapsibleTrigger asChild>
                    <button className={cn("flex w-full items-center justify-between rounded-md p-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent", pathname.startsWith(link.href) && 'bg-sidebar-accent')}>
                    <div className="flex items-center gap-2">
                        <link.icon className="h-5 w-5" />
                        <span>{link.label}</span>
                    </div>
                    <ChevronDown className={cn("h-4 w-4 transition-transform", openMenu === link.href && "rotate-180")} />
                    </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <ul className='ml-4 mt-2 border-l border-sidebar-border pl-4 space-y-2'>
                    {link.subLinks.map((subLink) => (
                        <li key={subLink.href}>
                        <Link href={subLink.href} onClick={() => handleLinkClick(subLink.href)} className={cn("flex items-center gap-2 rounded-md p-1.5 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground", pathname === subLink.href && 'text-sidebar-primary-foreground font-semibold')}>
                            <subLink.icon className="h-5 w-5" />
                            <span>{subLink.label}</span>
                        </Link>
                        </li>
                    ))}
                    </ul>
                </CollapsibleContent>
                </Collapsible>
            ) : (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => handleLinkClick(link.href)} className={cn("flex items-center gap-2 rounded-md p-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent", pathname === link.href && 'bg-sidebar-primary text-sidebar-primary-foreground')}>
                      <link.icon className="h-5 w-5" />
                      <span>{link.label}</span>
                  </Link>
                </li>
            )
            })}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter className='flex-col items-start gap-4'>
          <Separator className="bg-sidebar-border/50" />
            <div className="flex items-center justify-between w-full">
            <div className='flex items-center gap-2'>
                <Moon className="h-5 w-5"/>
                <span>Dark Mode</span>
            </div>
            <Switch id="dark-mode-desktop" />
          </div>
          <Separator className="bg-sidebar-border/50"/>
        <button onClick={handleLogout} className="flex items-center gap-2 w-full p-2 rounded-md hover:bg-sidebar-accent">
          <LogOut className="h-5 w-5" />
          <span>Cerrar sesión</span>
        </button>
      </SidebarFooter>
    </Sidebar>
  );

  // --- RENDERIZADO PARA PANTALLAS PEQUEÑAS (EL NUEVO DISEÑO) ---
  const MobileSidebarPage = () => (
    <div className="md:hidden flex flex-col h-full w-full bg-muted/30">
        {/* Cabecera Fija */}
        <header className="flex-shrink-0 bg-primary text-primary-foreground shadow-md relative h-28">
            <div className="absolute top-0 left-0 w-full h-full z-0">
                <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="w-full h-full">
                    <path d="M0 0 H100 V10 C 50 20, 50 0, 0 10 Z" fill="hsl(var(--primary))" />
                </svg>
            </div>
            <div className="relative z-10 p-4 flex items-center gap-2">
                <div className="bg-white/20 text-primary-foreground rounded-lg p-1.5">
                    <Gem className="h-5 w-5" />
                </div>
                <span className="font-semibold text-lg">FacturaPro33</span>
            </div>
        </header>
        
        {/* Contenido Desplazable */}
        <main className="flex-1 overflow-y-auto p-4 space-y-3 -mt-12 relative z-10">
             {NAV_LINKS.map((link) => {
                const LinkIcon = iconMapping[link.href] || link.icon;
                const color = iconColors[link.href] || 'text-primary';
                
                 if (currentUser?.role !== 'Administrador' && (link.href === '/users' || link.href === '/empresas')) {
                    return null;
                }

                return link.subLinks ? (
                    <Collapsible key={link.href} open={openMenu === link.href} onOpenChange={() => setOpenMenu(openMenu === link.href ? null : link.href)}>
                        <Card className="overflow-hidden shadow-sm">
                            <CollapsibleTrigger className="w-full">
                                <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50">
                                    <div className="flex items-center gap-4">
                                        <LinkIcon className={cn("h-6 w-6", color)} />
                                        <span className="font-semibold">{link.label}</span>
                                    </div>
                                    <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition-transform", openMenu === link.href && "rotate-180")} />
                                </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <div className="bg-muted/50 p-4 border-t">
                                    <ul className="space-y-3">
                                        {link.subLinks.map(sublink => (
                                            <li key={sublink.href}>
                                                <button onClick={() => handleLinkClick(sublink.href)} className="flex items-center gap-3 w-full text-left text-muted-foreground hover:text-foreground">
                                                    <sublink.icon className="h-5 w-5" />
                                                    <span>{sublink.label}</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </CollapsibleContent>
                        </Card>
                    </Collapsible>
                ) : (
                    <Card key={link.href} className="shadow-sm">
                         <button onClick={() => handleLinkClick(link.href)} className="w-full">
                            <CardContent className="p-4 flex items-center gap-4 hover:bg-muted/50">
                                <LinkIcon className={cn("h-6 w-6", color)} />
                                <span className="font-semibold">{link.label}</span>
                            </CardContent>
                        </button>
                    </Card>
                );
            })}
        </main>
        
        {/* Pie de Página Fijo */}
        <footer className="flex-shrink-0 bg-primary text-primary-foreground p-4 shadow-top space-y-4">
            <div className="flex items-center justify-between w-full">
                <div className='flex items-center gap-2'>
                    <Moon className="h-5 w-5"/>
                    <span>Dark Mode</span>
                </div>
                <Switch id="dark-mode-mobile" />
            </div>
             <Separator className="bg-white/20"/>
             <button onClick={handleLogout} className="flex items-center justify-center gap-2 w-full p-2 rounded-md bg-white/10 hover:bg-white/20">
                <LogOut className="h-5 w-5" />
                <span>Cerrar Sesión</span>
            </button>
        </footer>
    </div>
  );

  // El componente AppSidebar ahora decide qué versión mostrar.
  // En el layout, el contenedor (Sheet) para móvil simplemente mostrará la versión de página completa.
  return (
    <>
      <DesktopSidebar />
      <MobileSidebarPage />
    </>
  );
}
