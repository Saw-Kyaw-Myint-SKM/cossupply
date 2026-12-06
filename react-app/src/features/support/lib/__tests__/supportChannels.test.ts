import { describe, expect, it } from 'vitest';
import { translate } from '../../../../lib/i18n-context';
import { CONTACT_CHANNEL_ORDER } from '../../../content/contactDetails';
import { resolveSupportChannels } from '../supportChannels';

describe('resolveSupportChannels', () => {
  it('keeps the documented channel order and drops unknown ids', () => {
    expect(resolveSupportChannels(['phone', 'viber', 'unknown'])).toEqual([
      'viber',
      'phone',
    ]);
  });

  it('accepts the channel ids case-insensitively', () => {
    expect(resolveSupportChannels(['Telegram', 'EMAIL'])).toEqual(['telegram', 'email']);
  });

  it('falls back to every channel when the server sends none', () => {
    expect(resolveSupportChannels([])).toEqual([...CONTACT_CHANNEL_ORDER]);
  });
});

describe('support i18n', () => {
  it('uses the approved English notice verbatim', () => {
    expect(translate('en', 'supportNotice')).toBe(
      "This is an AI assistant. Please don't share personal information (phone, address, payment details) here. Chats are stored for 90 days and processed by an AI provider. Sign in to view your own quotation.",
    );
  });

  it('uses the approved Myanmar notice verbatim', () => {
    expect(translate('my', 'supportNotice')).toBe(
      'ဒါက AI assistant ပါ။ ကိုယ်ရေးကိုယ်တာ အချက်အလက် (ဖုန်း၊ လိပ်စာ၊ ငွေပေးချေမှု အချက်အလက်) ဒီမှာ မရေးပါနဲ့။ စကားပြောမှတ်တမ်းကို ၉၀ ရက် သိမ်းထားပြီး AI provider ဆီ ပို့ပါတယ်။ သင့် quotation ကို ကြည့်ဖို့ login လိုပါတယ်။',
    );
  });

  it('has a Myanmar string for every support key', () => {
    const keys = [
      'supportOpen',
      'supportTitle',
      'supportAccept',
      'supportInputPlaceholder',
      'supportSend',
      'supportTyping',
      'supportError',
      'supportRetry',
      'supportSignIn',
      'supportHandoff',
      'supportNewChat',
      'supportLimitReached',
      'supportStarterQuotation',
      'supportStarterDelivery',
      'supportStarterCod',
    ] as const;

    for (const key of keys) {
      expect(translate('my', key).trim().length).toBeGreaterThan(0);
    }
  });
});
