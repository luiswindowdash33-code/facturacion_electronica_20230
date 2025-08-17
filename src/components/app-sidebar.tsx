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
import { NAV_LINKS } from '@/lib/constants';
import { Gem, LogOut, Moon, Menu } from 'lucide-react';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleSidebar, state } = useSidebar();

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
              <Menu className="h-6 w-6 text-sidebar-foreground" />
           </button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu className="gap-4 mt-8">
            {NAV_LINKS.map((link) => (
              <SidebarMenuItem key={link.href}>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith(link.href)}
                  tooltip={{ children: link.label, side: 'right', align: 'center' }}
                >
                  <Link href={link.href}>
                    <link.icon />
                    <span>{link.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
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
