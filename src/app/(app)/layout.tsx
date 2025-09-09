
'use client';
import { AppSidebar } from '@/components/app-sidebar';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showSidebar, setShowSidebar] = useState(false);

  useEffect(() => {
    // Show sidebar only if a user is logged in
    const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    setShowSidebar(!!storedUser);
  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden">
      {showSidebar && <AppSidebar />}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
