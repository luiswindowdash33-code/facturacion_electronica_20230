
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
  MonitorSmartphone,
  ShoppingCart,
  Receipt,
  TestTubeDiagonal,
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
  { href: '/app/dashboard', label: 'Resumen', icon: LayoutDashboard },
  { href: '/app/dashboard-pro', label: 'Dashboard Pro', icon: TrendingUp },
  { href: '/app/pos', label: 'Punto de Venta', icon: MonitorSmartphone },
  { 
    href: '/app/invoices', 
    label: 'Comprobantes', 
    icon: FileText,
    subLinks: [
      { href: '/app/invoices/new-invoice', label: 'Factura', icon: PlusCircle },
      { href: '/app/invoices/new-receipt', label: 'Boleta', icon: PlusCircle },
      { href: '/app/invoices/new-credit-note', label: 'Nota de Crédito', icon: FileMinus },
      { href: '/app/invoices/consultas', label: 'Consultas', icon: Search },
    ]
  },
   { 
    href: '/app/reports', 
    label: 'Reportes', 
    icon: AreaChart,
    subLinks: [
      { href: '/app/reports/taxes', label: 'Reporte de Impuestos', icon: Receipt },
      { href: '/app/reports/cash-report', label: 'Reporte de Caja', icon: DollarSign },
      { href: '/app/reports/inventory-movements', label: 'Kardex de Inventario', icon: History },
      { href: '/app/reports/inventory-report', label: 'Inventario Valorizado', icon: Warehouse },
    ]
  },
  { 
    href: '/app/products', 
    label: 'Productos', 
    icon: Box,
    subLinks: [
      { href: '/app/products', label: 'Catálogo', icon: Box },
      { href: '/app/products/manual-purchase', label: 'Registrar Compra', icon: ShoppingCart },
      { href: '/app/products/bulk-load', label: 'Carga Masiva', icon: Upload },
    ]
  },
  { href: '/app/clients', label: 'Clientes', icon: Users },
  { 
    href: '/app/empresas', 
    label: 'Empresa', 
    icon: Briefcase,
    subLinks: [
        { href: '/app/empresas/sucursales', label: 'Sucursales', icon: Briefcase },
        { href: '/app/empresas/configuracion-sunat', label: 'Configuración SUNAT', icon: Settings },
        { href: '/app/admin/pruebas', label: 'Laboratorio de Pruebas', icon: TestTubeDiagonal },
    ]
  },
  { href: '/app/users', label: 'Usuarios', icon: UserCog },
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
