import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_LOCALE,
  I18nProvider,
  translate,
} from '../../../../lib/i18n-context';
import type { SupportConfig } from '../../api/supportApi';
import type { SupportChatController } from '../../hooks/useSupportChat';
import {
  createInitialSupportChatState,
  historyToMessages,
  type SupportChatState,
} from '../../lib/supportChatState';
import { SupportPanel } from '../SupportPanel';
import { SupportWidgetView } from '../SupportWidget';

const config: SupportConfig = {
  enabled: true,
  disabled_reason: null,
  channels: ['viber', 'email'],
};

const t = (key: Parameters<typeof translate>[1]) => translate(DEFAULT_LOCALE, key);

function makeChat(overrides: Partial<SupportChatState> = {}): SupportChatController {
  const state: SupportChatState = {
    ...createInitialSupportChatState(true),
    config,
    configStatus: 'ready',
    ...overrides,
  };

  return {
    state,
    open: vi.fn(),
    close: vi.fn(),
    toggle: vi.fn(),
    acceptNotice: vi.fn(),
    send: vi.fn(async () => undefined),
    retry: vi.fn(async () => undefined),
    startNewChat: vi.fn(async () => undefined),
    clearError: vi.fn(),
  };
}

function renderPanel(state: Partial<SupportChatState>): string {
  return renderToString(
    <I18nProvider>
      <MemoryRouter>
        <SupportPanel chat={makeChat(state)} onClose={() => undefined} />
      </MemoryRouter>
    </I18nProvider>,
  );
}

function renderWidget(chat: SupportChatController): string {
  return renderToString(
    <I18nProvider>
      <MemoryRouter>
        <SupportWidgetView chat={chat} />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('SupportPanel notice gate', () => {
  it('shows the approved notice and no composer until accepted', () => {
    const html = renderPanel({ noticeAccepted: false });

    expect(html).toContain('This is an AI assistant');
    expect(html).toContain('Sign in to view your own quotation.');
    expect(html).toContain(t('supportAccept'));
    expect(html).not.toContain(`placeholder="${t('supportInputPlaceholder')}"`);
    expect(html).not.toContain('<textarea');
  });

  it('unlocks the composer after acceptance', () => {
    const html = renderPanel({ noticeAccepted: true });

    expect(html).not.toContain('This is an AI assistant');
    expect(html).toContain('<textarea');
    expect(html).toContain(`placeholder="${t('supportInputPlaceholder')}"`);
    expect(html).toContain('aria-label="' + t('supportSend') + '"');
  });
});

describe('SupportPanel transcript', () => {
  it('renders user and assistant bubbles, product chips and the typing indicator', () => {
    const html = renderPanel({
      messages: [
        {
          id: 'u-1',
          role: 'user',
          content: 'Do you have A4 paper?',
          products: [],
          suggestions: [],
        },
        {
          id: 'a-1',
          role: 'assistant',
          content: 'Yes, A4 copy paper is in stock.',
          products: [{ id: 12, name: 'A4 copy paper', url: '/products/12' }],
          suggestions: [],
          outcome: 'answer',
        },
      ],
      typing: true,
    });

    expect(html).toContain('Do you have A4 paper?');
    expect(html).toContain('Yes, A4 copy paper is in stock.');
    expect(html).toContain('href="/products/12"');
    expect(html).toContain('A4 copy paper');
    expect(html).toContain(t('supportTyping'));
    expect(html).toContain('aria-live="polite"');
  });

  it('shows an error with a retry action', () => {
    const html = renderPanel({
      error: 'server_error',
      lastFailedMessage: 'Do you have A4 paper?',
    });

    expect(html).toContain('role="alert"');
    expect(html).toContain(t('supportServerError'));
    expect(html).toContain(t('supportRetry'));
  });

  it('renders clickable suggestion chips for the latest assistant message', () => {
    const html = renderPanel({
      messages: [
        {
          id: 'u-1',
          role: 'user',
          content: 'ဘလိုပို့လည်း',
          products: [],
          suggestions: [],
        },
        {
          id: 'a-1',
          role: 'assistant',
          content: 'ဘယ်အကြောင်းကို မေးတာလဲ?',
          products: [],
          suggestions: ['Delivery fee', 'Quotation request'],
          outcome: 'answer',
        },
      ],
    });

    expect(html).toContain('Delivery fee');
    expect(html).toContain('Quotation request');
  });

  it('restores a previous conversation from history', () => {
    const html = renderPanel({
      messages: historyToMessages([
        { id: 1, role: 'user', content: 'What is the MOQ?' },
        { id: 2, role: 'assistant', content: 'The minimum order is shown on each product.' },
      ]),
    });

    expect(html).toContain('What is the MOQ?');
    expect(html).toContain('The minimum order is shown on each product.');
  });

  it('offers the three starter questions before the first message', () => {
    const html = renderPanel({ messages: [] });

    expect(html).toContain(t('supportStarterQuotation'));
    expect(html).toContain(t('supportStarterDelivery'));
    expect(html).toContain(t('supportStarterCod'));
  });
});

describe('SupportPanel handoff states', () => {
  it('shows the reason and contact channels from contactDetails', () => {
    const html = renderPanel({
      handoff: { reason: 'needs_human', channels: ['viber', 'email'] },
    });

    expect(html).toContain(t('supportHandoff'));
    expect(html).toContain(t('supportHandoffNeedsHuman'));
    expect(html).toContain('viber://chat?number=%2B959000000000');
    expect(html).toContain('mailto:support@cos.shop');
    expect(html).not.toContain('tel:+959000000000');
  });

  it('shows the sign-in card for a guest quotation handoff', () => {
    const html = renderPanel({
      handoff: { reason: 'guest', channels: ['viber', 'email'] },
    });

    expect(html).toContain(t('supportSignInBody'));
    expect(html).toContain('href="/login"');
    expect(html).not.toContain('viber://chat?number=%2B959000000000');
  });

  it('keeps the composer visible under a human handoff card', () => {
    const html = renderPanel({
      remainingMessages: 27,
      handoff: { reason: 'needs_human', channels: ['viber'] },
    });

    expect(html).toContain(t('supportHandoff'));
    expect(html).toContain('<textarea');
    expect(html).toContain(`placeholder="${t('supportInputPlaceholder')}"`);
  });

  it('shows the daily cap notice without a new-chat action', () => {
    const html = renderPanel({
      remainingMessages: 0,
      limitReason: 'daily_limit',
      handoff: { reason: 'cap', channels: ['viber'] },
    });

    expect(html).toContain(t('supportLimitReachedBody'));
    expect(html).toContain(t('supportDailyLimitReached'));
    expect(html).not.toContain(t('supportHandoffCap'));
    expect(html).not.toContain(t('supportNewChat'));
    expect(html).not.toContain('<textarea');
  });

  it('shows contact channels when the visitor is throttled', () => {
    const html = renderPanel({ rateLimited: true, error: 'rate_limited' });

    expect(html).toContain(t('supportRateLimited'));
    expect(html).toContain(t('supportRateLimitedBody'));
    expect(html).toContain('viber://chat?number=%2B959000000000');
  });
});

describe('SupportWidgetView', () => {
  it('hides the widget entirely when the feature config is disabled', () => {
    const chat = makeChat({ config: { ...config, enabled: false } });
    expect(renderWidget(chat)).toBe('');
  });

  it('renders the launcher when enabled and closed', () => {
    const html = renderWidget(makeChat());

    expect(html).toContain(`aria-label="${t('supportOpen')}"`);
    expect(html).toContain('fixed bottom-20 right-4');
  });

  it('renders a modal panel with the 380px desktop width and full-width sheet', () => {
    const html = renderWidget(makeChat({ isOpen: true }));

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('w-full');
    expect(html).toContain('sm:w-[380px]');
    expect(html).toContain(`aria-label="${t('supportClose')}"`);
  });
});
