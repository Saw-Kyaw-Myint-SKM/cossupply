/**
 * Storefront page metadata sent with each support message.
 *
 * Only allow-listed page keys ever leave the browser. The raw pathname and
 * query string are never forwarded, so the assistant can tailor its answer
 * without turning the URL into a prompt-injection channel.
 */
export const SUPPORT_PAGE_KEYS = [
  'home',
  'contact',
  'product_list',
  'product_detail',
  'category_list',
  'cart',
  'login',
  'register',
  'dashboard',
  'profile',
  'notifications',
  'quotation_list',
  'quotation_form',
  'quotation_form_excel',
  'quotation_detail',
  'order_list',
  'order_detail',
] as const;

export type SupportPageKey = (typeof SUPPORT_PAGE_KEYS)[number];

export interface SupportPageContext {
  key: SupportPageKey;
  /** Only the product detail page forwards an entity id. */
  entity_id?: number;
}

function productIdFromPath(pathname: string): number | null {
  const match = pathname.match(/^\/products\/(\d+)\/?$/);
  if (!match) return null;

  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Map the current SPA location to a support page key. Returns null for
 * unknown pages, admin routes and anything the allow-list does not cover.
 */
export function supportPageContextFromPath(
  pathname: string,
  hash = '',
): SupportPageContext | null {
  if (pathname.startsWith('/admin')) return null;

  const productId = productIdFromPath(pathname);
  if (productId !== null) {
    return { key: 'product_detail', entity_id: productId };
  }

  if (pathname === '/' || pathname === '') {
    return { key: hash === '#contact' ? 'contact' : 'home' };
  }

  if (pathname === '/products') return { key: 'product_list' };
  if (pathname === '/categories') return { key: 'category_list' };
  if (pathname === '/cart') return { key: 'cart' };
  if (pathname === '/contact') return { key: 'contact' };
  if (pathname === '/login') return { key: 'login' };
  if (pathname === '/register') return { key: 'register' };
  if (pathname === '/dashboard') return { key: 'dashboard' };
  if (pathname === '/profile') return { key: 'profile' };
  if (pathname === '/notifications') return { key: 'notifications' };
  if (pathname === '/quotations') return { key: 'quotation_list' };
  if (pathname === '/quotations/new') return { key: 'quotation_form' };
  if (pathname === '/quotations/new/excel') {
    return { key: 'quotation_form_excel' };
  }
  if (pathname === '/orders') return { key: 'order_list' };

  if (/^\/quotations\/[^/]+\/versions\/[^/]+\/?$/.test(pathname)) {
    return { key: 'quotation_detail' };
  }
  if (/^\/quotations\/[^/]+\/?$/.test(pathname)) {
    return { key: 'quotation_detail' };
  }
  if (/^\/orders\/[^/]+\/?$/.test(pathname)) {
    return { key: 'order_detail' };
  }

  return null;
}
