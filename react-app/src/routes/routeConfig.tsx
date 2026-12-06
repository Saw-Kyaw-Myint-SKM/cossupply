import { createBrowserRouter, Navigate } from 'react-router-dom';

// Lazy load pages
import { lazy, Suspense } from 'react';

// Public Pages
const HomePage = lazy(() => import('../features/products/pages/HomePage'));
const ProductListPage = lazy(() => import('../features/products/pages/ProductListPage'));
const ProductDetailPage = lazy(() => import('../features/products/pages/ProductDetailPage'));
const CategoryListPage = lazy(() => import('../features/products/pages/CategoryListPage'));
const CartPage = lazy(() => import('../features/cart/pages/CartPage'));

// Auth Pages
const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage'));

// Customer Pages
const CustomerDashboardPage = lazy(() => import('../features/dashboard/pages/CustomerDashboardPage'));
const ProfilePage = lazy(() => import('../features/customer/pages/ProfilePage'));
const NotificationsPage = lazy(() => import('../features/notifications/pages/NotificationsPage'));
const QuotationRequestFormPage = lazy(() => import('../features/quotations/pages/QuotationRequestFormPage'));
const QuotationListPage = lazy(() => import('../features/quotations/pages/QuotationListPage'));
const QuotationDetailPage = lazy(() => import('../features/quotations/pages/QuotationDetailPage'));
const OrderListPage = lazy(() => import('../features/orders/pages/OrderListPage'));
const OrderDetailPage = lazy(() => import('../features/orders/pages/OrderDetailPage'));

// Admin Pages
const AdminLoginPage = lazy(() => import('../features/admin/pages/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('../features/admin/pages/AdminDashboardPage'));
const AdminSettingsPage = lazy(() => import('../features/admin/pages/AdminSettingsPage'));
const AdminCategoryListPage = lazy(() => import('../features/admin/pages/CategoryListPage'));
const CategoryFormPage = lazy(() => import('../features/admin/pages/CategoryFormPage'));
const AdminUserListPage = lazy(() => import('../features/admin/pages/AdminUserListPage'));
const AdminUserFormPage = lazy(() => import('../features/admin/pages/AdminUserFormPage'));
const BannerListPage = lazy(() => import('../features/admin/pages/BannerListPage'));
const BannerFormPage = lazy(() => import('../features/admin/pages/BannerFormPage'));
const SupplierListPage = lazy(() => import('../features/admin/pages/SupplierListPage'));
const SupplierFormPage = lazy(() => import('../features/admin/pages/SupplierFormPage'));
// The public pages claim `CategoryListPage`, `ProductListPage`, and
// `ProductDetailPage`, so the admin duplicates get an `Admin` prefix here.
const AdminProductListPage = lazy(() => import('../features/admin/pages/ProductListPage'));
const AdminProductFormPage = lazy(() => import('../features/admin/pages/ProductFormPage'));
const QuotationRequestListPage = lazy(
  () => import('../features/admin/pages/QuotationRequestListPage'),
);
const QuotationRequestDetailPage = lazy(
  () => import('../features/admin/pages/QuotationRequestDetailPage'),
);
const AdminQuotationRequestCreatePage = lazy(
  () => import('../features/admin/pages/AdminQuotationRequestCreatePage'),
);
const QuotationVersionDetailPage = lazy(
  () => import('../features/admin/pages/QuotationVersionDetailPage'),
);
const QuotationVersionsPage = lazy(
  () => import('../features/admin/pages/QuotationVersionsPage'),
);
const QuotationVersionFormPage = lazy(
  () => import('../features/admin/pages/QuotationVersionFormPage'),
);
const AdminOrderListPage = lazy(() => import('../features/admin/pages/OrderListPage'));
const AdminOrderDetailPage = lazy(() => import('../features/admin/pages/OrderDetailPage'));
const AdminEmailLogsPage = lazy(() => import('../features/admin/pages/EmailLogsPage'));
const AdminAuditLogsPage = lazy(() => import('../features/admin/pages/AuditLogsPage'));
const AdminCustomersPage = lazy(() => import('../features/admin/pages/CustomersPage'));
const AdminSupportConversationsPage = lazy(
  () => import('../features/admin/pages/SupportConversationsPage'),
);
const AdminSupportConversationDetailPage = lazy(
  () => import('../features/admin/pages/SupportConversationDetailPage'),
);

// Layout
import { AppLayout } from '../components/layout/AppLayout';
import { AdminLayout } from '../components/layout/AdminLayout';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { NotificationsLayout } from '../components/layout/NotificationsLayout';

// Route guards
import {
  AdminProtectedRoute,
  AuthenticatedRoute,
  CustomerProtectedRoute,
  GuestRoute,
} from './guards';
import { RouteErrorPage } from './RouteErrorPage';
import { useI18n } from '../lib/i18n-context';

// Loading fallback
const PageLoader = () => {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center min-h-screen" role="status">
      <span className="sr-only">{t('loading')}</span>
      <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-ink"></div>
    </div>
  );
};

const NotFoundPage = () => {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900">404</h1>
        <p className="mt-2 text-gray-600">{t('pageNotFound')}</p>
      </div>
    </div>
  );
};

export const router = createBrowserRouter([
  // Admin routes with AdminLayout
  {
    path: '/admin',
    element: (
      <AdminProtectedRoute>
        <AdminLayout />
      </AdminProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: <Navigate to="/admin/dashboard" replace />,
      },
      {
        path: 'dashboard',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminDashboardPage />
          </Suspense>
        ),
      },
      {
        path: 'notifications',
        element: (
          <Suspense fallback={<PageLoader />}>
            <NotificationsPage />
          </Suspense>
        ),
      },
      {
        path: 'settings',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminSettingsPage />
          </Suspense>
        ),
      },
      {
        path: 'categories',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminCategoryListPage />
          </Suspense>
        ),
      },
      {
        path: 'categories/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <CategoryFormPage />
          </Suspense>
        ),
      },
      {
        path: 'categories/:id/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <CategoryFormPage />
          </Suspense>
        ),
      },
      {
        path: 'admin-users',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminUserListPage />
          </Suspense>
        ),
      },
      {
        path: 'admin-users/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminUserFormPage />
          </Suspense>
        ),
      },
      {
        path: 'admin-users/:id/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminUserFormPage />
          </Suspense>
        ),
      },
      {
        path: 'banners',
        element: (
          <Suspense fallback={<PageLoader />}>
            <BannerListPage />
          </Suspense>
        ),
      },
      {
        path: 'banners/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <BannerFormPage />
          </Suspense>
        ),
      },
      {
        path: 'banners/:id/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <BannerFormPage />
          </Suspense>
        ),
      },
      {
        path: 'suppliers',
        element: (
          <Suspense fallback={<PageLoader />}>
            <SupplierListPage />
          </Suspense>
        ),
      },
      {
        path: 'suppliers/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <SupplierFormPage />
          </Suspense>
        ),
      },
      {
        path: 'suppliers/:id/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <SupplierFormPage />
          </Suspense>
        ),
      },
      {
        path: 'products',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminProductListPage />
          </Suspense>
        ),
      },
      {
        path: 'products/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminProductFormPage />
          </Suspense>
        ),
      },
      {
        path: 'products/:id/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminProductFormPage />
          </Suspense>
        ),
      },
      {
        path: 'quotations',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestListPage />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestListPage />
          </Suspense>
        ),
      },
      {
        path: 'excel-requests',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestListPage intake="excel" />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminQuotationRequestCreatePage />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests/:requestId',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestDetailPage />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests/:requestId/versions',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationVersionsPage />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests/:requestId/versions/new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationVersionFormPage />
          </Suspense>
        ),
      },
      {
        path: 'quotation-requests/:requestId/versions/:versionId',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationVersionDetailPage />
          </Suspense>
        ),
      },
      {
        path: 'quotations/:quotationId/edit',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationVersionFormPage />
          </Suspense>
        ),
      },
      {
        path: 'orders',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminOrderListPage />
          </Suspense>
        ),
      },
      {
        path: 'orders/:orderId',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminOrderDetailPage />
          </Suspense>
        ),
      },
      {
        path: 'email-logs',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminEmailLogsPage />
          </Suspense>
        ),
      },
      {
        path: 'audit-logs',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminAuditLogsPage />
          </Suspense>
        ),
      },
      {
        path: 'customers',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminCustomersPage />
          </Suspense>
        ),
      },
      {
        path: 'support',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminSupportConversationsPage />
          </Suspense>
        ),
      },
      {
        path: 'support/:conversationId',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AdminSupportConversationDetailPage />
          </Suspense>
        ),
      },
    ],
  },

  // Customer and public routes with AppLayout
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      // Public Routes
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <HomePage />
          </Suspense>
        ),
      },
      {
        path: 'products',
        element: (
          <Suspense fallback={<PageLoader />}>
            <ProductListPage />
          </Suspense>
        ),
      },
      {
        path: 'products/:id',
        element: (
          <Suspense fallback={<PageLoader />}>
            <ProductDetailPage />
          </Suspense>
        ),
      },
      {
        path: 'categories',
        element: (
          <Suspense fallback={<PageLoader />}>
            <CategoryListPage />
          </Suspense>
        ),
      },
      {
        // Old /contact bookmarks now land on the home page's contact section.
        path: 'contact',
        element: <Navigate to="/#contact" replace />,
      },
      {
        path: 'cart',
        element: (
          <Suspense fallback={<PageLoader />}>
            <CartPage />
          </Suspense>
        ),
      },

      // Auth Routes (redirect if already authenticated)
      {
        path: 'login',
        element: (
          <GuestRoute redirectPath="/dashboard">
            <Suspense fallback={<PageLoader />}>
              <LoginPage />
            </Suspense>
          </GuestRoute>
        ),
      },
      {
        path: 'register',
        element: (
          <GuestRoute redirectPath="/dashboard">
            <Suspense fallback={<PageLoader />}>
              <RegisterPage />
            </Suspense>
          </GuestRoute>
        ),
      },

      // Admin Auth Route (outside admin layout)
      {
        path: 'admin/login',
        element: (
          <GuestRoute redirectPath="/admin/dashboard">
            <Suspense fallback={<PageLoader />}>
              <AdminLoginPage />
            </Suspense>
          </GuestRoute>
        ),
      },

      // 404
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },

  // Notifications are shared by customers and admins, so the shell is picked
  // per role: customers get the dashboard layout, admins the storefront header.
  {
    path: '/notifications',
    element: (
      <AuthenticatedRoute>
        <NotificationsLayout />
      </AuthenticatedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <NotificationsPage />
          </Suspense>
        ),
      },
    ],
  },

  // Customer routes own their layout: the storefront header, mobile drawer,
  // and page padding must never wrap the dashboard.
  {
    path: '/dashboard',
    element: (
      <CustomerProtectedRoute>
        <CustomerLayout />
      </CustomerProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <CustomerDashboardPage />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: '/profile',
    element: (
      <CustomerProtectedRoute>
        <CustomerLayout />
      </CustomerProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <ProfilePage />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: '/quotations',
    element: (
      <CustomerProtectedRoute>
        <CustomerLayout />
      </CustomerProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationListPage />
          </Suspense>
        ),
      },
      {
        path: 'new',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestFormPage />
          </Suspense>
        ),
      },
      {
        path: 'new/excel',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationRequestFormPage requestMode="excel" />
          </Suspense>
        ),
      },
      {
        path: ':id',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationDetailPage />
          </Suspense>
        ),
      },
      {
        path: ':id/versions/:versionId',
        element: (
          <Suspense fallback={<PageLoader />}>
            <QuotationDetailPage />
          </Suspense>
        ),
      },
    ],
  },
  {
    path: '/orders',
    element: (
      <CustomerProtectedRoute>
        <CustomerLayout />
      </CustomerProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <Suspense fallback={<PageLoader />}>
            <OrderListPage />
          </Suspense>
        ),
      },
      {
        path: ':id',
        element: (
          <Suspense fallback={<PageLoader />}>
            <OrderDetailPage />
          </Suspense>
        ),
      },
    ],
  },
]);
