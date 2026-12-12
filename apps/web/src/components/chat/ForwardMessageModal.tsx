'use client';

import { Forward, X } from 'lucide-react';
import type { ChatMessage, ConversationSummary } from '@/lib/api/types';
import { AvatarBadge, Button } from '@/components/ui/Primitives';

interface ForwardMessageModalProps {
  message: ChatMessage | null;
  conversations: ConversationSummary[];
  getTitle: (conv: ConversationSummary) => string;
  forwardingId: string | null;
  onClose: () => void;
  onForward: (targetConversationId: string) => void;
}

export function ForwardMessageModal({
  message,
  conversations,
  getTitle,
  forwardingId,
  onClose,
  onForward,
}: ForwardMessageModalProps) {
  if (!message) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Forward className="h-4 w-4 text-[var(--uc-brand)]" />
            <h3 className="text-sm font-bold">Forward Message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 px-4 py-2.5 text-xs text-[var(--uc-text-secondary)]">
          <p className="line-clamp-2">{message.body || `[${message.message_type}]`}</p>
        </div>

        <div className="max-h-72 divide-y divide-[var(--uc-border)] overflow-y-auto">
          {conversations.map((conv) => {
            const title = getTitle(conv);
            return (
              <div
                key={conv.conversation_id}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <AvatarBadge name={title} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{title}</p>
                    <p className="text-[10px] text-[var(--uc-text-muted)] capitalize">
                      {conv.type} chat
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={forwardingId === conv.conversation_id}
                  onClick={() => onForward(conv.conversation_id)}
                >
                  Send
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
