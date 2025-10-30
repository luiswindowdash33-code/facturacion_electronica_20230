
'use client';

import { usePathname, useRouter } from 'next/navigation';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NAV_LINKS } from '@/lib/constants';
import { Gem, LogOut, Moon, ChevronDown, UserCog, Briefcase, AreaChart, LayoutDashboard, Users, Box, FileText, Switch as SwitchIcon } from 'lucide-react';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { Card, CardContent } from './ui/card';
import { Avatar, AvatarFallback } from './ui/avatar';


const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface AppSidebarProps {
  onLinkClick?: () => void;
}

const iconMapping: { [key: string]: React.ElementType } = {
  '/dashboard': LayoutDashboard,
  '/dashboard-pro': LayoutDashboard,
  '/invoices': FileText,
  '/products': Box,
  '/reports': AreaChart,
  '/clients': Users,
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
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('theme');
    setIsDarkMode(theme === 'dark');

    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (storedUser) {
      const user = JSON.parse(storedUser);
      setCurrentUser(user);
    }
    
    const parentPath = `/${pathname.split('/')[1]}`;
    if(NAV_LINKS.some(link => link.href === parentPath && link.subLinks)) {
      setOpenMenu(parentPath);
    }
  }, [pathname]);

  const toggleTheme = (checked: boolean) => {
    const newTheme = checked ? 'dark' : 'light';
    setIsDarkMode(checked);
    localStorage.setItem('theme', newTheme);
    if (checked) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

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
                        <button onClick={() => handleLinkClick(subLink.href)} className={cn("flex items-center gap-2 rounded-md p-1.5 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground w-full text-left", pathname === subLink.href && 'text-sidebar-primary-foreground font-semibold bg-sidebar-primary')}>
                            <subLink.icon className="h-5 w-5" />
                            <span>{subLink.label}</span>
                        </button>
                        </li>
                    ))}
                    </ul>
                </CollapsibleContent>
                </Collapsible>
            ) : (
                <li key={link.href}>
                  <button onClick={() => handleLinkClick(link.href)} className={cn("flex items-center gap-2 rounded-md p-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent w-full text-left", pathname === link.href && 'bg-sidebar-primary text-sidebar-primary-foreground')}>
                      <link.icon className="h-5 w-5" />
                      <span>{link.label}</span>
                  </button>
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
            <Switch id="dark-mode-desktop" checked={isDarkMode} onCheckedChange={toggleTheme} />
          </div>
          <Separator className="bg-sidebar-border/50"/>
        <button onClick={handleLogout} className="flex items-center gap-2 w-full p-2 rounded-md hover:bg-sidebar-accent">
          <LogOut className="h-5 w-5" />
          <span>Cerrar sesión</span>
        </button>
      </SidebarFooter>
    </Sidebar>
  );

 const MobileSidebarPage = () => (
    <div className="md:hidden flex flex-col h-full w-full bg-background overflow-x-hidden">
        <header className="bg-primary p-4 h-40 rounded-b-full w-[150%] -ml-[25%] -mb-16">
            <div className="flex items-center gap-2 max-w-sm mx-auto pl-4 pt-4">
                <div className="bg-white/20 text-primary-foreground rounded-lg p-1.5">
                    <Gem className="h-5 w-5" />
                </div>
                <span className="font-semibold text-lg text-primary-foreground">FacturaPro33</span>
            </div>
        </header>
        
        <main className="flex-1 overflow-y-auto px-4 space-y-3 pb-32 pt-8">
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
             <Card>
                <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Moon className="h-6 w-6 text-slate-500" />
                        <span className="font-semibold">Modo Oscuro</span>
                    </div>
                    <Switch id="dark-mode-mobile" checked={isDarkMode} onCheckedChange={toggleTheme} />
                </CardContent>
             </Card>
        </main>
        
        <footer className="bg-primary text-primary-foreground p-4 shadow-top space-y-4 rounded-t-3xl">
          <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-3">
                  <Avatar className='h-8 w-8'>
                      <AvatarFallback className="bg-primary-foreground text-primary font-bold">
                          {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
                      </AvatarFallback>
                  </Avatar>
                  <span className='font-semibold'>{currentUser?.name || 'Usuario'}</span>
              </div>
              <button onClick={handleLogout} className="flex items-center justify-center gap-2 p-2 rounded-md bg-white/10 hover:bg-white/20">
                  <LogOut className="h-5 w-5" />
                  <span className="font-semibold">Salir</span>
              </button>
          </div>
        </footer>
    </div>
  );

  return (
    <>
      <DesktopSidebar />
      <MobileSidebarPage />
    </>
  );
}
