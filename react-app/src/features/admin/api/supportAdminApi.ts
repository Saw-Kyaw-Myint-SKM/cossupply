/**
 * Admin AI support chat API (Task 17).
 *
 * Read-only conversation list/detail plus a hard delete that the backend
 * audits. Usage is the same counters the public widget enforces.
 */
import { apiRequest, type ApiResponse } from '../../../api/client';
import { toQueryString, type PaginationMeta } from '../../../api/query';

export interface SupportConversationCustomer {
  id: number;
  name: string;
  phone: string | null;
}

export interface SupportConversationSummary {
  id: number;
  conversation_id: string;
  locale: string;
  message_count: number;
  consecutive_failures: number;
  last_outcome: string | null;
  needs_handoff: boolean;
  last_activity_at: string | null;
  closed_at: string | null;
  created_at: string | null;
  customer: SupportConversationCustomer | null;
  ip_address: string | null;
}

export interface SupportConversationMessage {
  id: string;
  role: string;
  content: string;
  status: string | null;
  created_at: string | null;
}

export interface SupportConversationDetail {
  conversation: SupportConversationSummary;
  messages: SupportConversationMessage[];
}

export interface SupportUsage {
  today: {
    calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_micro_usd: number;
  };
  month: {
    cost_micro_usd: number;
  };
  budget_micro_usd: number;
  daily_limit: number;
  remaining_today: number;
}

export function listSupportConversations(params: {
  page?: number;
  per_page?: number;
  customer_id?: number;
  date_from?: string;
  date_to?: string;
} = {}): Promise<ApiResponse<{ conversations: SupportConversationSummary[]; meta: PaginationMeta }>> {
  return apiRequest(`/admin/support/conversations${toQueryString(params)}`);
}

export function getSupportConversation(
  conversationId: number | string,
): Promise<ApiResponse<SupportConversationDetail>> {
  return apiRequest(`/admin/support/conversations/${conversationId}`);
}

export function deleteSupportConversation(
  conversationId: number | string,
): Promise<ApiResponse<{ deleted: true }>> {
  return apiRequest(`/admin/support/conversations/${conversationId}`, { method: 'DELETE' });
}

export function getSupportUsage(): Promise<ApiResponse<SupportUsage>> {
  return apiRequest('/admin/support/usage');
}

export function formatUsdFromMicro(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}
