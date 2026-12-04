import { useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  FiBox,
  FiClipboard,
  FiGrid,
  FiHome,
  FiImage,
  FiMenu,
  FiSettings,
  FiShield,
  FiTruck,
  FiUser,
  FiUsers,
  FiX,
  FiLogOut,
  FiFileText,
  FiChevronDown,
  FiChevronRight,
  FiShoppingCart,
  FiBell,
} from 'react-icons/fi';
import { useAuth } from '../../lib/auth-context';
import logo from '../../assets/logo.png';
import { useI18n, type TranslationKey } from '../../lib/i18n-context';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';
import { AdminNotificationToasts } from '../../features/notifications/components/AdminNotificationToasts';
import { AreaSwitch } from './AreaSwitch';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';

interface NavItem {
  to: string;
  icon: ReactNode;
  label: TranslationKey;
  children?: NavItem[];
}

const NAV_LINKS: NavItem[] = [
  { to: '/admin/notifications', icon: <FiBell />, label: 'notifications' },
  { to: '/admin/dashboard', icon: <FiHome />, label: 'dashboard' },
  {
    to: '/admin/quotation-requests',
    icon: <FiClipboard />,
    label: 'quotations',
    children: [
      { to: '/admin/quotation-requests', icon: <FiFileText />, label: 'quotations' },
    ]
  },
  { to: '/admin/orders', icon: <FiTruck />, label: 'orders' },
  { to: '/admin/products', icon: <FiBox />, label: 'products' },
  { to: '/admin/suppliers', icon: <FiUsers />, label: 'suppliers' },
  { to: '/admin/customers', icon: <FiUser />, label: 'customersTitle' },
  { to: '/admin/categories', icon: <FiGrid />, label: 'categories' },
  { to: '/admin/banners', icon: <FiImage />, label: 'banners' },
  { to: '/admin/admin-users', icon: <FiShield />, label: 'adminUsers' },
  { to: '/admin/settings', icon: <FiSettings />, label: 'settings' },
];

/** Admin-user management is super admin only; the API 403s everyone else. */
const SUPER_ADMIN_ONLY_LINKS = ['/admin/admin-users'];

/**
 * Longest-prefix page titles for the sticky top bar. Detail and form routes
 * (`/admin/products/new`, `/admin/orders/:id`) inherit their list's title.
 * The two log pages are linked from the dashboard but not the sidebar.
 */
const PAGE_TITLES: Array<{ prefix: string; label: TranslationKey }> = [
  { prefix: '/admin/notifications', label: 'notifications' },
  { prefix: '/admin/quotation-requests', label: 'quotations' },
  { prefix: '/admin/admin-users', label: 'adminUsers' },
  { prefix: '/admin/email-logs', label: 'emailDeliveryLog' },
  { prefix: '/admin/audit-logs', label: 'auditTrail' },
  { prefix: '/admin/customers', label: 'customersTitle' },
  { prefix: '/admin/categories', label: 'categories' },
  { prefix: '/admin/suppliers', label: 'suppliers' },
  { prefix: '/admin/products', label: 'products' },
  { prefix: '/admin/settings', label: 'settings' },
  { prefix: '/admin/banners', label: 'banners' },
  { prefix: '/admin/orders', label: 'orders' },
  { prefix: '/admin/dashboard', label: 'dashboard' },
];

function pageTitleFor(pathname: string): TranslationKey {
  const match = PAGE_TITLES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  return match?.label ?? 'admin';
}

function NavSection({ item, onClose }: { item: NavItem; onClose: () => void }) {
  const location = useLocation();
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const hasChildren = item.children && item.children.length > 0;

  const isActive = (path: string) => {
    if (path === '/admin/dashboard') {
      return location.pathname === '/admin/dashboard';
    }
    return location.pathname.startsWith(path);
  };

  const active = isActive(item.to);

  if (hasChildren) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
            active
              ? 'bg-gray-100 text-gray-900'
              : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className={active ? 'text-gray-900' : 'text-gray-400'}>
              {item.icon}
            </span>
            {t(item.label)}
          </div>
          {isOpen ? (
            <FiChevronDown className="h-4 w-4" />
          ) : (
            <FiChevronRight className="h-4 w-4" />
          )}
        </button>
        {isOpen && (
          <ul className="mt-1 ml-4 space-y-1 border-l border-gray-200 pl-4">
            {item.children!.map((child) => (
              <li key={child.to}>
                <Link
                  to={child.to}
                  onClick={onClose}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                    location.pathname === child.to
                      ? 'bg-gray-100 text-gray-900 font-medium'
                      : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                  }`}
                >
                  {t(child.label)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <Link
      to={item.to}
      onClick={onClose}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-gray-100 text-gray-900'
          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
      }`}
      aria-current={active ? 'page' : undefined}
    >
      <span className={active ? 'text-gray-900' : 'text-gray-400'}>
        {item.icon}
      </span>
      {t(item.label)}
    </Link>
  );
}

export function AdminLayout() {
  const { admin, adminLogout } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isSuperAdmin = admin?.role === 'super_admin';
  const visibleNavLinks = isSuperAdmin
    ? NAV_LINKS
    : NAV_LINKS.filter((link) => !SUPER_ADMIN_ONLY_LINKS.includes(link.to));
  const pageTitle = t(pageTitleFor(location.pathname));

  return (
    <div className="aurora-stage flex min-h-screen">
      <AdminNotificationToasts />

      {/* Mobile sidebar backdrop */}
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform border-r border-gray-200 bg-white/80 backdrop-blur-xl transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-16 items-center justify-between px-4 border-b border-gray-200">
            <Link to="/admin/dashboard" className="flex items-center gap-2">
              <img
                src={logo}
                alt={t('adminBrand')}
                className="h-8 w-auto"
              />
              <span className="text-xs font-medium text-gray-400">{t('admin')}</span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              aria-label={t('closeSidebar')}
            >
              <FiX className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={t('adminNavigation')}>
            <ul className="space-y-1">
              {visibleNavLinks.map((link) => (
                <li key={link.to}>
                  <NavSection item={link} onClose={() => setSidebarOpen(false)} />
                </li>
              ))}
            </ul>
          </nav>

          {/* User section */}
          <div className="border-t border-gray-200 p-4">
            <Link
              to="/"
              className="mb-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            >
              <FiShoppingCart className="h-4 w-4" aria-hidden="true" />
              {t('goToShop')}
            </Link>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white">
                {admin?.name?.charAt(0).toUpperCase() ?? t('adminAvatarFallback')}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{admin?.name}</p>
                <p className="text-xs text-gray-500 capitalize">{admin?.role?.replace('_', ' ')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={adminLogout}
              className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            >
              <FiLogOut className="h-4 w-4" aria-hidden="true" />
              {t('signOut')}
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex flex-1 flex-col min-w-0 lg:ml-64">
        {/* Top bar: the current page on the left, the way back to the shop
            on the right. Visible at every breakpoint so the area switch is
            always one tap away. */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/60 bg-white/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 lg:hidden"
            aria-label={t('openSidebar')}
          >
            <FiMenu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900 sm:text-base">
              {pageTitle}
            </p>
            <p className="truncate text-xs text-gray-500 md:hidden">{admin?.name}</p>
          </div>
          <LanguageSwitcher />
          <NotificationBell />
          <AreaSwitch
            to="/"
            label={t('shop')}
            icon={<FiShoppingCart />}
            description={t('goToShop')}
          />
        </header>

        {/* Page content — smaller gutters on phones so admin cards and lists
            get the full width they need. */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
