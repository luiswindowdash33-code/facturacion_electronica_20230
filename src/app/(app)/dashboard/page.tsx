import { RecentInvoices } from '@/components/dashboard/recent-invoices';
import { StatCard } from '@/components/dashboard/stat-card';
import { DollarSign, Users, FileText, Activity } from 'lucide-react';

export default function DashboardPage() {
  return (
    <main className="flex-1 px-4 md:px-8 pt-8 md:pt-12 pb-4 md:pb-8 flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">
          Bienvenido, Usuario Demo
        </h1>
        <p className="text-muted-foreground">
          Empresa: Mi Negocio S.A.C.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard 
          title="Ingresos Totales"
          icon={DollarSign}
          value="S/ 45,231.89"
          note="+20.1% desde el mes pasado"
        />
        <StatCard 
          title="Clientes Activos"
          icon={Users}
          value="+235"
          note="+18.1% desde el mes pasado"
        />
        <StatCard 
          title="Facturas Pendientes"
          icon={FileText}
          value="12"
          note="+19% desde el mes pasado"
        />
        <StatCard 
          title="Actividad Reciente"
          icon={Activity}
          value="+573"
          note="+201 desde la última hora"
        />
      </div>
      <RecentInvoices />
    </main>
  );
}
