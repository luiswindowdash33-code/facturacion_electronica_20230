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
  useSidebar,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NAV_LINKS } from '@/lib/constants';
import { Gem, LogOut, Moon, Menu, ChevronDown } from 'lucide-react';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleSidebar, state } = useSidebar();
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const handleLogout = () => {
    // In a real app, you would clear the session here
    router.push('/login');
  };

  return (
      <Sidebar collapsible='icon'>
        <SidebarHeader className="relative">
          <div className="flex items-center gap-2">
             <div className="bg-primary text-primary-foreground rounded-lg p-1.5">
              <Gem className="h-5 w-5" />
            </div>
            <span className="font-semibold text-lg group-data-[collapsible=icon]:hidden">FacturaPro</span>
          </div>
           <button
            onClick={toggleSidebar}
            className="absolute -right-8 top-1/2 -translate-y-1/2 group-data-[collapsible=icon]:-right-10"
           >
              <Menu className="h-6 w-6 text-foreground" />
           </button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="gap-4 mt-8">
            {NAV_LINKS.map((link) => (
              link.subLinks ? (
                <Collapsible key={link.href} open={openMenu === link.href} onOpenChange={() => setOpenMenu(openMenu === link.href ? null : link.href)}>
                  <CollapsibleTrigger asChild>
                     <SidebarMenuButton
                      isActive={pathname.startsWith(link.href)}
                      tooltip={{ children: link.label, side: 'right', align: 'center' }}
                      className="justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <link.icon className="h-5 w-5" />
                        <span>{link.label}</span>
                      </div>
                      <ChevronDown className={cn("h-4 w-4 transition-transform", openMenu === link.href && "rotate-180")} />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="group-data-[collapsible=icon]:hidden">
                    <ul className='ml-4 mt-2 border-l border-border pl-4 space-y-2'>
                       {link.subLinks.map((subLink) => (
                        <li key={subLink.href}>
                           <SidebarMenuButton
                            asChild
                            isActive={pathname === subLink.href}
                            variant='ghost'
                            className='h-auto py-1.5'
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
                    tooltip={{ children: link.label, side: 'right', align: 'center' }}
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
        <SidebarFooter className='flex-col items-start gap-4'>
            <Separator className="bg-sidebar-border/50" />
             <div className="flex items-center justify-between w-full group-data-[collapsible=icon]:justify-center">
                <div className='flex items-center gap-2'>
                    <Moon className="h-5 w-5"/>
                    <span className="group-data-[collapsible=icon]:hidden">Dark Mode</span>
                </div>
                <Switch id="dark-mode" className="group-data-[collapsible=icon]:hidden" />
            </div>
            <Separator className="bg-sidebar-border/50"/>
          <div className="flex items-center gap-3 w-full">
            <button onClick={handleLogout} className="flex items-center gap-2 w-full">
                <LogOut className="h-5 w-5" />
                <span className="group-data-[collapsible=icon]:hidden">Cerrar sesión</span>
            </button>
          </div>
        </SidebarFooter>
      </Sidebar>
  );
}
