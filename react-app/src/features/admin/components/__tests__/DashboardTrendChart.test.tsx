import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../../../lib/i18n-context';
import { DashboardTrendChart } from '../DashboardTrendChart';

const points = [
  {
    date: '2026-12-06',
    hour: 0,
    orders: 1,
    quotation_requests: 2,
    requesting_customers: 1,
  },
  {
    date: '2026-12-06',
    hour: 1,
    orders: 0,
    quotation_requests: 1,
    requesting_customers: 1,
  },
];

describe('DashboardTrendChart', () => {
  it('renders a labelled chart, legend and accessible data table', () => {
    const html = renderToString(
      <I18nProvider>
        <DashboardTrendChart
          points={points}
          totals={{
            orders: 1,
            quotation_requests: 3,
            requesting_customers: 2,
          }}
          granularity="hour"
        />
      </I18nProvider>,
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('Activity chart');
    expect(html).toContain('Orders');
    expect(html).toContain('Quotations');
    expect(html).toContain('Requesting customers');
    expect(html).toContain('<div class="sr-only"><table>');
    expect(html).toContain('00:00');
    expect(html).toContain('01:00');
  });

  it('renders nothing without data points', () => {
    const html = renderToString(
      <I18nProvider>
        <DashboardTrendChart
          points={[]}
          totals={{
            orders: 0,
            quotation_requests: 0,
            requesting_customers: 0,
          }}
          granularity="hour"
        />
      </I18nProvider>,
    );

    expect(html).toBe('');
  });
});
