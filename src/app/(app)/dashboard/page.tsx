
'use client';

import { useEffect, useState } from 'react';
import { RecentInvoices } from '@/components/dashboard/recent-invoices';
import { StatCard } from '@/components/dashboard/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { FileText, ShoppingCart, Star, Wallet, AlertTriangle, Store } from 'lucide-react';
import { getDashboardStats } from './actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabaseClient } from '@/lib/supabaseClient';
import type { Branch } from '@/app/(app)/empresas/page';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  
  const activeBranchName = branches.find(b => b.id.toString() === selectedBranchId)?.name || 'Todas las Tiendas';

  useEffect(() => {
    async function loadInitialData() {
      const storedUser = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      if (storedUser) {
          const user = JSON.parse(storedUser);
          setCurrentUser(user);
          if (user.role === 'Colaborador' && user.tienda_id) {
              setSelectedBranchId(user.tienda_id.toString());
          }
      }

      if (JSON.parse(storedUser || '{}').role === 'Administrador') {
          const { data, error } = await supabaseClient.from('empresas').select('*');
          if (error) {
              setError("No se pudieron cargar las tiendas para el filtro.");
          } else {
              setBranches(data || []);
          }
      }
    }
    loadInitialData();
  }, []);

  useEffect(() => {
    async function loadData() {
      if (!currentUser) return;

      setLoading(true);
      setError(null);
      
      const tiendaIdNum = currentUser.role === 'Administrador' 
        ? (selectedBranchId === 'all' ? undefined : Number(selectedBranchId))
        : currentUser.tienda_id;

      try {
        const statsResult = await getDashboardStats(tiendaIdNum);
        if (statsResult.error) {
          throw new Error(statsResult.error);
        }
        setStats(statsResult.data);
      } catch (e: any) {
        setError(e.message);
        setStats(null); // Limpiar stats en caso de error
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [currentUser, selectedBranchId]);

  return (
    <main className="flex-1">
      <div className="flex flex-col gap-8 p-4 md:p-8">
        <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Bienvenido, {currentUser?.name || 'Usuario'}
            </h1>
            <p className="text-muted-foreground">
              Viendo datos para: {currentUser?.role === 'Administrador' ? activeBranchName : currentUser?.empresas?.name || 'Sin tienda'}
            </p>
          </div>
          {currentUser?.role === 'Administrador' && (
             <div className="w-full sm:w-auto space-y-2">
                <Label htmlFor="branch-select" className="flex items-center gap-2 text-sm"><Store className="h-4 w-4"/> Filtrar por Tienda</Label>
                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                    <SelectTrigger id="branch-select" className="w-full sm:w-[220px]">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Todas las tiendas</SelectItem>
                        {branches.map(branch => (
                            <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
          )}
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
              />
              <StatCard 
                title="Total de Productos Vendidos Hoy"
                icon={ShoppingCart}
                value={stats.totalItemsSold > 0 ? stats.totalItemsSold.toString() : '-'}
                note="Total de unidades de productos"
                color="text-green-600"
              />
              <StatCard 
                title="Producto Más Vendido (Hoy)"
                icon={Star}
                value={stats.topProduct}
                note="Producto con más unidades vendidas"
                color="text-amber-600"
              />
              <StatCard 
                title="Pago Más Usado (Hoy)"
                icon={Wallet}
                value={stats.topPaymentMethod}
                note="Método de pago más frecuente"
                color="text-violet-600"
              />
            </>
          ) : null}
        </div>
        <RecentInvoices />
      </div>
    </main>
  );
}
