
'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NAV_LINKS } from '@/lib/constants';
import { Gem, LogOut, Moon, ChevronDown } from 'lucide-react';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { ScrollArea } from './ui/scroll-area';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface AppSidebarProps {
  onLinkClick?: () => void;
}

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
    router.push('/users');
  };

  const handleLinkClick = () => {
    if (onLinkClick) {
      onLinkClick();
    }
  }

  return (
      <Sidebar>
        <SidebarHeader className="relative">
          <div className="flex items-center gap-2">
             <div className="bg-primary text-primary-foreground rounded-lg p-1.5">
              <Gem className="h-5 w-5" />
            </div>
            <span className="font-semibold text-lg">FacturaPro</span>
          </div>
        </SidebarHeader>
        <ScrollArea className="flex-1">
          <SidebarContent>
            <SidebarMenu className="gap-4 mt-8">
              {NAV_LINKS.map((link) => (
                link.subLinks ? (
                  <Collapsible key={link.href} open={openMenu === link.href} onOpenChange={() => setOpenMenu(openMenu === link.href ? null : link.href)}>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        isActive={pathname.startsWith(link.href)}
                        className="justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <link.icon className="h-5 w-5" />
                          <span>{link.label}</span>
                        </div>
                        <ChevronDown className={cn("h-4 w-4 transition-transform", openMenu === link.href && "rotate-180")} />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <ul className='ml-4 mt-2 border-l border-border pl-4 space-y-2'>
                        {link.subLinks.map((subLink) => (
                          <li key={subLink.href}>
                            <SidebarMenuButton
                              asChild
                              isActive={pathname === subLink.href}
                              variant='ghost'
                              className='h-auto py-1.5'
                              onClick={handleLinkClick}
                            >
                              <Link href={subLink.href}>
                                <subLink.icon className="h-5 w-5" />
                                <span>{subLink.label}</span>
                              </Link>
                            </SidebarMenuButton>
                          </li>
                        ))}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                ) : (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith(link.href)}
                      onClick={handleLinkClick}
                    >
                      <Link href={link.href}>
                        <link.icon className="h-5 w-5" />
                        <span>{link.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              ))}
            </SidebarMenu>
          </SidebarContent>
        </ScrollArea>
        <SidebarFooter className='flex-col items-start gap-4'>
            <Separator className="bg-sidebar-border/50" />
             <div className="flex items-center justify-between w-full">
                <div className='flex items-center gap-2'>
                    <Moon className="h-5 w-5"/>
                    <span>Dark Mode</span>
                </div>
                <Switch id="dark-mode" />
            </div>
            <Separator className="bg-sidebar-border/50"/>
          <div className="flex items-center gap-3 w-full">
            {currentUser ? (
                 <button onClick={handleLogout} className="flex items-center gap-2 w-full">
                    <LogOut className="h-5 w-5" />
                    <span>Cerrar sesión</span>
                </button>
            ): (
                 <button disabled className="flex items-center gap-2 w-full opacity-50 cursor-not-allowed">
                    <LogOut className="h-5 w-5" />
                    <span>Cerrar sesión</span>
                </button>
            )}
          </div>
        </SidebarFooter>
      </Sidebar>
  );
}
