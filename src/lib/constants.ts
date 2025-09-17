
import {
  LayoutDashboard,
  FileText,
  Users,
  Box,
  UserCog,
  Briefcase,
  type LucideIcon,
  PlusCircle,
  FileMinus,
  Search,
  AreaChart,
  Warehouse,
  History,
  DollarSign,
  Upload,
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
   { 
    href: '/reports', 
    label: 'Inventario', 
    icon: Warehouse,
    subLinks: [
      { href: '/reports/inventory-movements', label: 'Movimientos (Kardex)', icon: History },
      { href: '/reports/inventory-report', label: 'Reporte Valorizado', icon: DollarSign },
    ]
  },
  { 
    href: '/products', 
    label: 'Productos', 
    icon: Box,
    subLinks: [
        { href: '/products', label: 'Catálogo de Productos', icon: Box },
        { href: '/products/bulk-load', label: 'Carga Masiva', icon: Upload },
    ]
  },
  { href: '/clients', label: 'Clientes', icon: Users },
  { href: '/empresas', label: 'Empresa', icon: Briefcase },
  { href: '/users', label: 'Usuarios', icon: UserCog },
];
