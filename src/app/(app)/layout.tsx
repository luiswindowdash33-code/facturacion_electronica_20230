import { AppSidebar } from '@/components/app-sidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex">
        <AppSidebar />
        <main className="flex-1">
            <div className="p-4 sm:p-6 lg:p-8">
              {children}
            </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
