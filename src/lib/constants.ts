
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
  TrendingUp,
  Settings,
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
  { href: '/dashboard', label: 'Resumen', icon: FileText },
  { href: '/dashboard-pro', label: 'Dashboard', icon: LayoutDashboard },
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
  { href: '/products', label: 'Productos', icon: Box },
   { 
    href: '/reports', 
    label: 'Reportes', 
    icon: AreaChart,
    subLinks: [
      { href: '/reports/cash-report', label: 'Reporte de Caja', icon: DollarSign },
      { href: '/reports/inventory-movements', label: 'Kardex de Inventario', icon: History },
      { href: '/reports/inventory-report', label: 'Inventario Valorizado', icon: Warehouse },
    ]
  },
  { href: '/clients', label: 'Clientes', icon: Users },
  { 
    href: '/empresas', 
    label: 'Empresa', 
    icon: Briefcase,
    subLinks: [
        { href: '/empresas/sucursales', label: 'Sucursales', icon: Briefcase },
        { href: '/empresas/configuracion-sunat', label: 'Configuración SUNAT', icon: Settings },
    ]
  },
  { href: '/users', label: 'Usuarios', icon: UserCog },
];

export const sunatUnits = [
    { code: "NIU", description: "Unidad" },
    { code: "KGM", description: "Kilogramo" },
    { code: "LTR", description: "Litro" },
    { code: "GLL", description: "Galón" },
    { code: "TNE", description: "Tonelada" },
    { code: "MTR", description: "Metro" },
    { code: "M2", description: "Metro Cuadrado" },
    { code: "M3", description: "Metro Cúbico" },
    { code: "HUR", description: "Hora" },
    { code: "DAY", description: "Día" },
    { code: "ZZ", description: "Servicio" }
];
