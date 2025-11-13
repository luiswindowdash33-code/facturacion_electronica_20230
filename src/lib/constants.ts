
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
  { href: '/products', label: 'Productos', icon: Box },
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
    { code: "NIU", description: "Unidad (Bienes)", abbreviation: "UND" },
    { code: "ZZ", description: "Servicio", abbreviation: "SERV" },
    { code: "KGM", description: "Kilogramo", abbreviation: "KG" },
    { code: "LTR", description: "Litro", abbreviation: "LT" },
    { code: "GLL", description: "Galón", abbreviation: "GLL" },
    { code: "TNE", description: "Tonelada", abbreviation: "TNE" },
    { code: "MTR", description: "Metro", abbreviation: "M" },
    { code: "MTK", description: "Metro Cuadrado", abbreviation: "M2" },
    { code: "MTQ", description: "Metro Cúbico", abbreviation: "M3" },
    { code: "HUR", description: "Hora", abbreviation: "HR" },
    { code: "DAY", description: "Día", abbreviation: "DÍA" },
    { code: "BX", description: "Caja", abbreviation: "CAJA" },
    { code: "PK", description: "Paquete", abbreviation: "PAQ" },
    { code: "DZN", description: "Docena", abbreviation: "DOC" },
    { code: "MIL", description: "Millar", abbreviation: "MILL" }
];
