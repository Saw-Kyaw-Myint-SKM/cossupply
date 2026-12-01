/**
 * Customer profile API (Task 06).
 *
 * Wraps the `/customer/profile` endpoints from the agreed API contract:
 *
 *   GET /customer/profile
 *   PUT /customer/profile
 *
 * `phone` is READ-ONLY (the server ignores it on update); any form that
 * touches the profile must show it as a disabled input with a hint. The
 * quotation request form only *prefills* contact fields from the profile —
 * the values are sent to quotation-requests as request-time snapshots
 * (LogicFlow §5), never through this module.
 */
import { apiRequest, type ApiResponse } from '../../../api/client';

export type CustomerType = 'individual' | 'business';
export type CustomerStatus = string;

export interface CustomerProfile {
  id: number;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string;
  customer_type: CustomerType;
  status: CustomerStatus;
  created_at: string;
}

export interface CustomerProfileInput {
  name: string;
  company_name: string | null;
  /** Login identifier: required and unique. The server lowercases it. */
  email: string;
}

/** GET /customer/profile — the authenticated customer's own profile. */
export async function getCustomerProfile(): Promise<
  ApiResponse<{ customer: CustomerProfile }>
> {
  return apiRequest<{ customer: CustomerProfile }>('/customer/profile');
}

/**
 * PUT /customer/profile — updates `name`, `company_name`, and `email` only.
 * A body-supplied `phone` is ignored by the server, so this module never
 * sends one.
 */
export async function updateCustomerProfile(
  input: CustomerProfileInput,
): Promise<ApiResponse<{ customer: CustomerProfile }>> {
  return apiRequest<{ customer: CustomerProfile }>('/customer/profile', {
    method: 'PUT',
    body: JSON.stringify({
      name: input.name,
      company_name: input.company_name ?? '',
      email: input.email,
    }),
  });
}

export interface CustomerPasswordInput {
  current_password: string;
  password: string;
  password_confirmation: string;
}

/**
 * PUT /customer/profile/password — change the password after proving the
 * current one. Other devices are signed out by the server.
 */
export async function changeCustomerPassword(
  input: CustomerPasswordInput,
): Promise<ApiResponse<unknown>> {
  return apiRequest<unknown>('/customer/profile/password', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
