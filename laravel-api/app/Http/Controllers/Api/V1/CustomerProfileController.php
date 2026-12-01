<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateCustomerPasswordRequest;
use App\Http\Requests\Api\V1\UpdateCustomerProfileRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Authenticated customer self-service profile API.
 *
 * `phone`, `status` and `customer_type` are server-managed: phone is the
 * contact identifier and is silently ignored in update payloads. Email is
 * the login identifier, so it always stays present.
 */
class CustomerProfileController extends Controller
{
    /**
     * Show the profile of the authenticated customer. The password hash is
     * never exposed.
     */
    public function show(Request $request): JsonResponse
    {
        return $this->successResponse(['customer' => $this->profile($request->user())]);
    }

    /**
     * Update name, company name and email of the authenticated customer.
     */
    public function update(UpdateCustomerProfileRequest $request): JsonResponse
    {
        $customer = $request->user();

        $data = $request->validated();
        $data['email'] = Str::lower(trim($data['email']));

        $customer->update($data);

        return $this->successResponse(
            ['customer' => $this->profile($customer)],
            'Profile updated successfully.',
        );
    }

    /**
     * Change the authenticated customer's password. The current password is
     * verified by the form request; every other session token is revoked so a
     * stolen token cannot outlive the change.
     */
    public function updatePassword(UpdateCustomerPasswordRequest $request): JsonResponse
    {
        $customer = $request->user();
        $currentToken = $customer->currentAccessToken();

        $customer->update([
            'password' => Hash::make($request->validated('password')),
        ]);

        // Keep the session that made the change, drop all other devices.
        $customer->tokens()
            ->when($currentToken, fn ($query) => $query->whereKeyNot($currentToken->getKey()))
            ->delete();

        return $this->successResponse(null, 'Password updated successfully.');
    }

    /**
     * The profile shape shared by GET and PUT.
     *
     * @return array<string, mixed>
     */
    private function profile(mixed $customer): array
    {
        return [
            'id' => $customer->id,
            'name' => $customer->name,
            'company_name' => $customer->company_name,
            'email' => $customer->email,
            'phone' => $customer->phone,
            'customer_type' => $customer->customer_type,
            'status' => $customer->status,
            'created_at' => $customer->created_at?->toIso8601String(),
        ];
    }
}
