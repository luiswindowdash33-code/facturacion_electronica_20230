
import {
  LayoutDashboard,
  FileText,
  Users,
  Box,
  UserCog,
  Building2,
  Briefcase,
  type LucideIcon,
  PlusCircle,
  FileMinus,
  Search,
  AreaChart,
} from 'lucide-react';

export type SubNavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  subLinks?: SubNavLink[];
};

export const NAV_LINKS: NavLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { 
    href: '/invoices', 
    label: 'Comprobantes', 
    icon: FileText,
    subLinks: [
      { href: '/invoices/new-invoice', label: 'Crear Factura', icon: PlusCircle },
      { href: '/invoices/new-receipt', label: 'Crear Boleta', icon: PlusCircle },
      { href: '/invoices/new-credit-note', label: 'Crear Nota de Crédito', icon: FileMinus },
      { href: '/invoices/consultas', label: 'Consultas', icon: Search },
    ]
  },
  { href: '/reports/cash-report', label: 'Reporte de Caja', icon: AreaChart },
  { href: '/clients', label: 'Clientes', icon: Users },
  { href: '/products', label: 'Productos', icon: Box },
  { href: '/users', label: 'Usuarios', icon: UserCog },
  { href: '/branches', label: 'Sucursales', icon: Building2 },
  { href: '/company', label: 'Empresa', icon: Briefcase },
];
