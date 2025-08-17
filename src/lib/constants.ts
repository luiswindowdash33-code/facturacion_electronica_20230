import {
  LayoutDashboard,
  FileText,
  Users,
  Box,
  UserCog,
  Building2,
  Briefcase,
  type LucideIcon
} from 'lucide-react';

export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const NAV_LINKS: NavLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/invoices', label: 'Comprobantes', icon: FileText },
  { href: '/clients', label: 'Clientes', icon: Users },
  { href: '/products', label: 'Productos', icon: Box },
  { href: '/users', label: 'Usuarios', icon: UserCog },
  { href: '/branches', label: 'Sucursales', icon: Building2 },
  { href: '/company', label: 'Empresa', icon: Briefcase },
];
