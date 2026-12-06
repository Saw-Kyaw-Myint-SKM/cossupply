import { describe, expect, it } from 'vitest';
import { supportPageContextFromPath } from '../supportPageContext';

describe('supportPageContextFromPath', () => {
  it('maps the home page and contact anchor', () => {
    expect(supportPageContextFromPath('/')).toEqual({ key: 'home' });
    expect(supportPageContextFromPath('/', '#contact')).toEqual({ key: 'contact' });
  });

  it('maps catalog pages and forwards the product id', () => {
    expect(supportPageContextFromPath('/products')).toEqual({ key: 'product_list' });
    expect(supportPageContextFromPath('/products/12')).toEqual({
      key: 'product_detail',
      entity_id: 12,
    });
    expect(supportPageContextFromPath('/categories')).toEqual({ key: 'category_list' });
  });

  it('maps the cart, auth and customer pages', () => {
    expect(supportPageContextFromPath('/cart')).toEqual({ key: 'cart' });
    expect(supportPageContextFromPath('/login')).toEqual({ key: 'login' });
    expect(supportPageContextFromPath('/register')).toEqual({ key: 'register' });
    expect(supportPageContextFromPath('/dashboard')).toEqual({ key: 'dashboard' });
    expect(supportPageContextFromPath('/profile')).toEqual({ key: 'profile' });
    expect(supportPageContextFromPath('/notifications')).toEqual({ key: 'notifications' });
  });

  it('maps quotation and order pages without forwarding private ids', () => {
    expect(supportPageContextFromPath('/quotations')).toEqual({ key: 'quotation_list' });
    expect(supportPageContextFromPath('/quotations/new')).toEqual({ key: 'quotation_form' });
    expect(supportPageContextFromPath('/quotations/new/excel')).toEqual({
      key: 'quotation_form_excel',
    });
    expect(supportPageContextFromPath('/quotations/42')).toEqual({
      key: 'quotation_detail',
    });
    expect(supportPageContextFromPath('/quotations/42/versions/7')).toEqual({
      key: 'quotation_detail',
    });
    expect(supportPageContextFromPath('/orders')).toEqual({ key: 'order_list' });
    expect(supportPageContextFromPath('/orders/42')).toEqual({ key: 'order_detail' });
  });

  it('ignores unknown and admin pages', () => {
    expect(supportPageContextFromPath('/admin/dashboard')).toBeNull();
    expect(supportPageContextFromPath('/some-unknown-page')).toBeNull();
  });
});
