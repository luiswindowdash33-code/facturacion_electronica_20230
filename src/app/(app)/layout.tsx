import { AppSidebar } from '@/components/app-sidebar';
import { SidebarProvider, SidebarInset, Sidebar } from '@/components/ui/sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex">
        <AppSidebar />
        <main className="flex-1">
            <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              {children}
            </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
