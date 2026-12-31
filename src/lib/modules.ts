import {
  Banknote,
  BookOpen,
  Boxes,
  Building2,
  ChartNoAxesColumn,
  CircleDollarSign,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingCart,
  Truck,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser, ModuleCode } from '../types/api'

export function hasModuleAccess(
  user: AuthUser | null,
  module: ModuleCode,
): boolean {
  if (!user || user.is_superuser || user.company === null) return false
  if (!user.company.enabled_modules.includes(module)) return false
  return user.role === 'ADMIN' || user.allowed_modules.includes(module)
}

export function isCompanyAdmin(user: AuthUser | null): boolean {
  return Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.role === 'ADMIN',
  )
}

export interface NavigationItem {
  path: string
  label: string
  icon: LucideIcon
  group: string
  module?: ModuleCode
  adminOnly?: boolean
  platformOnly?: boolean
}

interface ModuleConfig {
  label: string
  navigation: NavigationItem[]
}

export const moduleRegistry: Record<ModuleCode, ModuleConfig> = {
  INVENTORY: {
    label: 'Inventory',
    navigation: [
      { path: '/inventory/products', label: 'Products', icon: Boxes, group: 'Inventory', module: 'INVENTORY' },
      { path: '/inventory/stock-units', label: 'Stock Units', icon: Package, group: 'Inventory', module: 'INVENTORY' },
    ],
  },
  PARTIES: {
    label: 'Parties',
    navigation: [
      { path: '/parties', label: 'Parties', icon: UsersRound, group: 'Operations', module: 'PARTIES' },
    ],
  },
  BILLING: {
    label: 'Billing',
    navigation: [
      { path: '/sales', label: 'Sales Invoices', icon: FileText, group: 'Operations', module: 'BILLING' },
      { path: '/purchases', label: 'Purchase Bills', icon: ShoppingCart, group: 'Operations', module: 'BILLING' },
    ],
  },
  SHIPPING: {
    label: 'Shipping',
    navigation: [
      { path: '/shipping', label: 'Shipments', icon: Truck, group: 'Operations', module: 'SHIPPING' },
    ],
  },
  ACCOUNTING: {
    label: 'Accounting',
    navigation: [
      { path: '/money/payments', label: 'Payments', icon: CircleDollarSign, group: 'Money', module: 'ACCOUNTING', adminOnly: true },
      { path: '/money/expenses', label: 'Expenses', icon: Banknote, group: 'Money', module: 'ACCOUNTING', adminOnly: true },
      { path: '/money/contra', label: 'Cash & Bank Transfer', icon: ClipboardList, group: 'Money', module: 'ACCOUNTING', adminOnly: true },
      { path: '/books/ledgers', label: 'Ledgers & Statements', icon: BookOpen, group: 'Books & Reports', module: 'ACCOUNTING', adminOnly: true },
      { path: '/books/vouchers', label: 'Vouchers', icon: FileText, group: 'Books & Reports', module: 'ACCOUNTING', adminOnly: true },
    ],
  },
  REPORTS: {
    label: 'Reports',
    navigation: [
      { path: '/reports', label: 'Reports', icon: ChartNoAxesColumn, group: 'Books & Reports', module: 'REPORTS', adminOnly: true },
    ],
  },
}

export const coreNavigation: NavigationItem[] = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { path: '/settings', label: 'Settings', icon: Settings, group: 'System', adminOnly: true },
  { path: '/platform/companies', label: 'Companies', icon: Building2, group: 'Platform', platformOnly: true },
]

export const navigationItems: NavigationItem[] = [
  coreNavigation[0],
  ...Object.values(moduleRegistry).flatMap(({ navigation }) => navigation),
  ...coreNavigation.slice(1),
]

export const navigationGroupOrder = [
  'Overview',
  'Operations',
  'Inventory',
  'Money',
  'Books & Reports',
  'System',
  'Platform',
]
