<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SupportConversationResource;
use App\Http\Resources\SupportMessageResource;
use App\Http\Traits\PaginationMeta;
use App\Models\Admin;
use App\Models\SupportConversation;
use App\Services\Audit\AuditLogService;
use App\Services\Support\SupportAiSettings;
use App\Services\Support\SupportCostGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Ai\Models\Conversation;
use Laravel\Ai\Models\ConversationMessage;

/**
 * Read-only admin access to AI support conversations, plus the usage panel.
 */
class AdminSupportController extends Controller
{
    use PaginationMeta;

    public function __construct(
        private readonly AuditLogService $auditLogs,
        private readonly SupportCostGuard $costGuard,
        private readonly SupportAiSettings $aiSettings,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'customer_id' => ['nullable', 'integer'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = SupportConversation::query()
            ->with(['customer', 'visitor'])
            ->orderByDesc('last_activity_at')
            ->orderByDesc('id');

        if (isset($filters['customer_id'])) {
            $query->where('customer_id', $filters['customer_id']);
        }

        if (isset($filters['date_from'])) {
            $query->whereDate('last_activity_at', '>=', $filters['date_from']);
        }

        if (isset($filters['date_to'])) {
            $query->whereDate('last_activity_at', '<=', $filters['date_to']);
        }

        $paginated = $query->paginate($filters['per_page'] ?? 20);

        return $this->successResponse([
            'conversations' => SupportConversationResource::collection($paginated->items()),
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    public function show(SupportConversation $conversation): JsonResponse
    {
        $conversation->load(['customer', 'visitor']);

        $messages = $conversation->messages()
            ->whereIn('role', ['user', 'assistant'])
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        return $this->successResponse([
            'conversation' => new SupportConversationResource($conversation),
            'messages' => SupportMessageResource::collection($messages),
        ]);
    }

    public function destroy(Request $request, SupportConversation $conversation): JsonResponse
    {
        $admin = $request->user();

        if (! $admin instanceof Admin) {
            return $this->forbiddenResponse('Forbidden.');
        }

        $oldData = [
            'conversation_id' => $conversation->conversation_id,
            'customer_id' => $conversation->customer_id,
            'message_count' => $conversation->message_count,
        ];

        DB::transaction(function () use ($conversation): void {
            ConversationMessage::query()
                ->where('conversation_id', $conversation->conversation_id)
                ->delete();

            Conversation::query()
                ->where('id', $conversation->conversation_id)
                ->delete();

            $conversation->delete();
        });

        $this->auditLogs->log(
            $admin,
            'support.conversation.deleted',
            'support_conversation',
            (string) $conversation->id,
            $oldData,
            [],
            $request->ip(),
        );

        return $this->successResponse(['deleted' => true], 'Conversation deleted.');
    }

    public function usage(): JsonResponse
    {
        return $this->successResponse($this->costGuard->summary());
    }

    /**
     * Check the saved DeepSeek key without spending model tokens.
     */
    public function testAiConnection(Request $request): JsonResponse
    {
        if ($request->user()?->isSuperAdmin() !== true) {
            return $this->forbiddenResponse('Forbidden.');
        }

        return $this->successResponse($this->aiSettings->testConnection());
    }
}
