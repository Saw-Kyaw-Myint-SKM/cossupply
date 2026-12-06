import { useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  FiBell,
  FiBox,
  FiClipboard,
  FiFileText,
  FiGrid,
  FiHome,
  FiImage,
  FiLogOut,
  FiMenu,
  FiMessageSquare,
  FiSettings,
  FiShield,
  FiShoppingCart,
  FiTruck,
  FiUser,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import { useAuth } from '../../lib/auth-context';
import logo from '../../assets/logo.png';
import { useI18n, type TranslationKey } from '../../lib/i18n-context';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';
import { AdminNotificationToasts } from '../../features/notifications/components/AdminNotificationToasts';
import { useNotifications } from '../../features/notifications/notification-context';
import { useAdminTodayCounters } from '../../features/admin/lib/useAdminTodayCounters';
import { AreaSwitch } from './AreaSwitch';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';

interface NavItem {
  to: string;
  icon: ReactNode;
  label: TranslationKey;
}

interface NavGroup {
  label: TranslationKey;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'adminNavOverview',
    items: [
      { to: '/admin/dashboard', icon: <FiHome className="h-4 w-4" />, label: 'dashboard' },
      { to: '/admin/notifications', icon: <FiBell className="h-4 w-4" />, label: 'notifications' },
    ],
  },
  {
    label: 'adminNavSales',
    items: [
      { to: '/admin/quotation-requests', icon: <FiClipboard className="h-4 w-4" />, label: 'quotations' },
      { to: '/admin/excel-requests', icon: <FiFileText className="h-4 w-4" />, label: 'excelUploads' },
      { to: '/admin/orders', icon: <FiTruck className="h-4 w-4" />, label: 'orders' },
    ],
  },
  {
    label: 'adminNavCatalog',
    items: [
      { to: '/admin/products', icon: <FiBox className="h-4 w-4" />, label: 'products' },
      { to: '/admin/suppliers', icon: <FiUsers className="h-4 w-4" />, label: 'suppliers' },
      { to: '/admin/categories', icon: <FiGrid className="h-4 w-4" />, label: 'categories' },
      { to: '/admin/banners', icon: <FiImage className="h-4 w-4" />, label: 'banners' },
    ],
  },
  {
    label: 'adminNavPeople',
    items: [
      { to: '/admin/customers', icon: <FiUser className="h-4 w-4" />, label: 'customersTitle' },
      { to: '/admin/support', icon: <FiMessageSquare className="h-4 w-4" />, label: 'aiChat' },
    ],
  },
  {
    label: 'adminNavSystem',
    items: [
      { to: '/admin/admin-users', icon: <FiShield className="h-4 w-4" />, label: 'adminUsers' },
      { to: '/admin/settings', icon: <FiSettings className="h-4 w-4" />, label: 'settings' },
    ],
  },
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
  { prefix: '/admin/excel-requests', label: 'excelUploads' },
  { prefix: '/admin/admin-users', label: 'adminUsers' },
  { prefix: '/admin/email-logs', label: 'emailDeliveryLog' },
  { prefix: '/admin/audit-logs', label: 'auditTrail' },
  { prefix: '/admin/customers', label: 'customersTitle' },
  { prefix: '/admin/support', label: 'aiChat' },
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

function isActivePath(pathname: string, to: string): boolean {
  if (to === '/admin/dashboard') {
    return pathname === to;
  }

  return pathname === to || pathname.startsWith(`${to}/`);
}

function AdminNavLink({
  item,
  onClose,
  badge,
  badgeTitle,
}: {
  item: NavItem;
  onClose: () => void;
  badge?: number;
  badgeTitle?: string;
}) {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const active = isActivePath(pathname, item.to);

  return (
    <li>
      <Link
        to={item.to}
        onClick={onClose}
        aria-current={active ? 'page' : undefined}
        className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-1 text-[12.5px] font-medium motion-safe:transition-colors ${
          active
            ? 'bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
        }`}
      >
        {active ? (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-[18px] w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-cyan-300 to-primary"
          />
        ) : null}
        <span
          className={`grid h-6 w-6 flex-none place-items-center rounded-md ring-1 ring-inset motion-safe:transition-colors ${
            active
              ? 'bg-white/[0.08] text-cyan-300 ring-white/10'
              : 'bg-white/[0.03] text-slate-500 ring-white/[0.05] group-hover:text-slate-300'
          }`}
        >
          {item.icon}
        </span>
        <span className="truncate">{t(item.label)}</span>
        {badge !== undefined && badge > 0 ? (
          <span
            className="ml-auto inline-flex min-w-[1.35rem] items-center justify-center rounded-full bg-cyan-400/15 px-1.5 text-[10px] font-bold leading-[1.35rem] text-cyan-200 ring-1 ring-inset ring-cyan-300/25"
            title={badgeTitle ?? t('unreadCount', { count: badge })}
          >
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export function AdminLayout() {
  const { admin, adminLogout } = useAuth();
  const { unreadCount } = useNotifications();
  const { t } = useI18n();
  const location = useLocation();
  const todayCounters = useAdminTodayCounters(location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isSuperAdmin = admin?.role === 'super_admin';
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: isSuperAdmin
      ? group.items
      : group.items.filter((item) => !SUPER_ADMIN_ONLY_LINKS.includes(item.to)),
  })).filter((group) => group.items.length > 0);
  const pageTitle = t(pageTitleFor(location.pathname));
  const initial = admin?.name?.charAt(0).toUpperCase() ?? t('adminAvatarFallback');

  return (
    <div className="aurora-stage flex min-h-screen">
      <AdminNotificationToasts />

      {/* Mobile sidebar backdrop */}
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Sidebar — deep ink desk with cyan wayfinding. */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[272px] transform overflow-hidden border-r border-white/10 bg-[#0a1322] text-slate-200 shadow-[20px_0_60px_-40px_rgba(2,6,23,0.9)] transition-transform duration-300 ease-[var(--ease-settle)] motion-reduce:transition-none lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-16 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-10 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl"
        />

        <div className="relative flex h-full flex-col">
          {/* Brand */}
          <div className="flex h-[64px] items-center justify-between border-b border-white/10 px-4">
            <Link to="/admin/dashboard" className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white p-1.5 shadow-[0_10px_24px_-14px_rgba(0,0,0,0.8)]">
                <img src={logo} alt={t('adminBrand')} className="h-5 w-auto" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold tracking-tight text-white">
                  CoSupply
                </span>
                <span className="block text-[10px] font-medium text-slate-400">
                  {t('admin')}
                </span>
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 lg:hidden"
              aria-label={t('closeSidebar')}
            >
              <FiX className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="relative flex-1 overflow-y-auto px-3 py-2 [scrollbar-color:rgba(148,163,184,0.25)_transparent] [scrollbar-width:thin]" aria-label={t('adminNavigation')}>
            {visibleGroups.map((group) => (
              <div key={group.label} className="mb-2 last:mb-0">
                <p className="px-3 pb-1 text-[9px] font-semibold text-slate-500">
                  {t(group.label)}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const badgeCount =
                      item.to === '/admin/notifications'
                        ? unreadCount
                        : item.to === '/admin/quotation-requests'
                          ? todayCounters?.quotation_requests
                          : item.to === '/admin/orders'
                            ? todayCounters?.orders
                            : undefined;
                    const badgeTitle =
                      badgeCount !== undefined &&
                      badgeCount > 0 &&
                      item.to !== '/admin/notifications'
                        ? t('newTodayCount', { count: badgeCount })
                        : undefined;

                    return (
                      <AdminNavLink
                        key={item.to}
                        item={item}
                        badge={badgeCount}
                        badgeTitle={badgeTitle}
                        onClose={() => setSidebarOpen(false)}
                      />
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* Account */}
          <div className="relative border-t border-white/10 p-2.5">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="flex items-center gap-2.5">
                <span className="relative grid h-9 w-9 flex-none place-items-center rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 text-[12px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(34,211,238,0.8)]">
                  {initial}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0a1322] bg-emerald-400"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">{admin?.name}</p>
                  <p className="truncate text-[10.5px] capitalize text-slate-400">
                    {admin?.role?.replace('_', ' ')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={adminLogout}
                className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] font-medium text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/70 motion-safe:transition-colors"
              >
                <FiLogOut className="h-4 w-4" aria-hidden="true" />
                {t('signOut')}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col lg:ml-[272px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/10 bg-[#0a1322]/95 px-4 text-white shadow-[0_12px_30px_-26px_rgba(2,6,23,0.95)] backdrop-blur-xl sm:px-6 lg:px-8">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-cyan-400/40 via-primary/20 to-transparent"
          />
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label={t('openSidebar')}
          >
            <FiMenu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="hidden text-[10px] font-medium text-slate-500 sm:block">
              {t('admin')}
            </p>
            <p className="truncate text-sm font-semibold text-white sm:text-[15px]">
              {pageTitle}
            </p>
            <p className="truncate text-[11px] text-slate-500 md:hidden">{admin?.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <NotificationBell tone="dark" />
            <span aria-hidden="true" className="hidden h-6 w-px bg-white/10 sm:block" />
            <AreaSwitch
              to="/"
              label={t('shop')}
              icon={<FiShoppingCart />}
              description={t('goToShop')}
            />
          </div>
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
