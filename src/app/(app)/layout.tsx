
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

    if (!storedUser && pathname !== '/users') {
        // If there is no user, we always show the user creation page.
        // But we still need the sidebar for navigation.
        setShowSidebar(true);
    } else if (storedUser) {
        setShowSidebar(true);
    }


  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden">
      <AppSidebar />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
