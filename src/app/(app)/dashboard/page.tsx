
'use client';

import { useEffect, useState } from 'react';
import { RecentInvoices } from '@/components/dashboard/recent-invoices';
import { StatCard } from '@/components/dashboard/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { FileText, ShoppingCart, Star, Wallet, AlertTriangle } from 'lucide-react';
import { getDashboardStats } from './actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const ACTIVE_USER_STORAGE_KEY = 'facturapro_active_user';

interface DashboardStats {
  dailyInvoicesCount: number;
  totalItemsSold: number;
  topProduct: string;
  topPaymentMethod: string;
}

function DashboardStatsSkeleton() {
  return (
    <>
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <Card className="col-span-1 md:col-span-2 lg:col-span-4 bg-destructive/10 border-destructive text-destructive-foreground">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          Error al Cargar Estadísticas
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm">{message}</p>
        <p className="text-xs opacity-80 mt-2">Por favor, revise la consola del servidor para más detalles e intente recargar la página.</p>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeUserName, setActiveUserName] = useState('Usuario');
  const [activeBranchName, setActiveBranchName] = useState('Cargando...');

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        let branchPrefix: string | undefined = undefined;
        const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        
        if (storedUser) {
          const user = JSON.parse(storedUser);
          setActiveUserName(user.name);

          if (user.role === 'Administrador') {
            setActiveBranchName('Todas las Tiendas (Vista de Administrador)');
            branchPrefix = undefined; // Admin ve todo
          } else if (user.empresas?.name) {
            setActiveBranchName(user.empresas.name);
            branchPrefix = user.empresas.serie_prefijo; // Colaborador ve su tienda
          } else {
            setActiveBranchName('Sin tienda asignada');
            branchPrefix = '____'; // Un prefijo imposible para que no traiga nada
          }
        }

        const statsResult = await getDashboardStats(branchPrefix);

        if (statsResult.error) {
          throw new Error(statsResult.error);
        }
        setStats(statsResult.data);

      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <main className="flex-1">
      <div className="flex flex-col gap-8 p-4 md:p-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">
            Bienvenido, {activeUserName}
          </h1>
          <p className="text-muted-foreground">
            Sucursal: {activeBranchName}
          </p>
        </header>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            <DashboardStatsSkeleton />
          ) : error ? (
            <ErrorCard message={error} />
          ) : stats ? (
            <>
              <StatCard 
                title="Comprobantes del Día"
                icon={FileText}
                value={stats.dailyInvoicesCount > 0 ? stats.dailyInvoicesCount.toString() : '-'}
                note="Facturas, boletas y N.C. de hoy"
                color="text-blue-600"
                bgColor="bg-blue-50"
              />
              <StatCard 
                title="Total de Productos Vendidos Hoy"
                icon={ShoppingCart}
                value={stats.totalItemsSold > 0 ? stats.totalItemsSold.toString() : '-'}
                note="Total de unidades de productos"
                color="text-green-600"
                bgColor="bg-green-50"
              />
              <StatCard 
                title="Producto Más Vendido (Hoy)"
                icon={Star}
                value={stats.topProduct}
                note="Producto con más unidades vendidas"
                color="text-amber-600"
                bgColor="bg-amber-50"
              />
              <StatCard 
                title="Pago Más Usado (Hoy)"
                icon={Wallet}
                value={stats.topPaymentMethod}
                note="Método de pago más frecuente"
                color="text-violet-600"
                bgColor="bg-violet-50"
              />
            </>
          ) : null}
        </div>
        <RecentInvoices />
      </div>
    </main>
  );
}
