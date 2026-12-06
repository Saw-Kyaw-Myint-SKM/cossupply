import type { TranslationKey } from '../../../lib/i18n-context';
import {
  CONTACT_CHANNEL_ORDER,
  type ContactChannelId,
} from '../../content/contactDetails';
import type { SupportHandoffReason } from '../api/supportApi';

/**
 * The server sends channel ids; keep `contactDetails.ts` as the single source
 * of handles and hrefs. Unknown or empty lists fall back to every public
 * channel so the handoff card can never be empty.
 */
export function resolveSupportChannels(channels: readonly string[]): ContactChannelId[] {
  const wanted = new Set(channels.map((channel) => channel.toLowerCase()));
  const matched = CONTACT_CHANNEL_ORDER.filter((channel) => wanted.has(channel));
  return matched.length > 0 ? matched : [...CONTACT_CHANNEL_ORDER];
}

export const SUPPORT_HANDOFF_REASON_KEYS: Record<SupportHandoffReason, TranslationKey> = {
  needs_human: 'supportHandoffNeedsHuman',
  repeated_failures: 'supportHandoffRepeated',
  cap: 'supportHandoffCap',
  user_request: 'supportHandoffUserRequest',
  guest: 'supportHandoffGuest',
  provider_error: 'supportHandoffProvider',
};
