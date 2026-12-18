import { useEffect, useState } from 'react';
import { Flag, MessagesSquare, Send, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { ConversationItem, MessageItem, UserProfile } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface AgriBridgeMessagesPanelProps {
  user: UserProfile;
  conversations: ConversationItem[];
  selectedConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onRefresh: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

export function AgriBridgeMessagesPanel({
  user,
  conversations,
  selectedConversationId,
  onSelectConversation,
  onRefresh,
  onFeedback,
}: AgriBridgeMessagesPanelProps) {
  const [threadMessages, setThreadMessages] = useState<MessageItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draftBody, setDraftBody] = useState('');
  const [sending, setSending] = useState(false);
  const [reportingMsgId, setReportingMsgId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const activeConv =
    conversations.find((c) => c.id === selectedConversationId) ?? conversations[0] ?? null;

  async function loadThread(convId: string) {
    setLoadingThread(true);
    try {
      const res = await apiFetch<{ messages: MessageItem[] }>(
        `/api/messages/conversations/${convId}`
      );
      setThreadMessages(res.messages);
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to load conversation.');
    } finally {
      setLoadingThread(false);
    }
  }

  useEffect(() => {
    if (activeConv?.id) {
      void loadThread(activeConv.id);
    } else {
      setThreadMessages([]);
    }
  }, [activeConv?.id]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !draftBody.trim()) return;
    setSending(true);
    try {
      await apiFetch(`/api/messages/conversations/${activeConv.id}/send`, {
        method: 'POST',
        body: JSON.stringify({ body: draftBody.trim() }),
      });
      setDraftBody('');
      await loadThread(activeConv.id);
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleReportMessage(messageId: string) {
    try {
      await apiFetch(`/api/messages/${messageId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason }),
      });
      setReportingMsgId(null);
      setReportReason('');
      onFeedback('success', 'Message reported to AgriBridge moderators for review.');
      if (activeConv) await loadThread(activeConv.id);
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Could not report message.');
    }
  }

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#123B2A] flex items-center gap-2">
            <MessagesSquare className="w-5 h-5 text-[#16834B]" />
            <span>AgriBridge Messages</span>
          </h2>
          <p className="text-xs text-[#51635B] mt-0.5">
            Transaction-scoped messaging linked directly to produce listings, quotations, shared
            orders, and assigned freight runs.
          </p>
        </div>
        <div className="text-[11px] font-medium text-[#51635B] bg-[#F8F7F0] border border-[#DCE2D8] rounded-lg px-3 py-1.5">
          Security: Never share Mobile Money PINs or wallet passwords in chat.
        </div>
      </div>

      {conversations.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-center space-y-2">
          <MessagesSquare className="w-8 h-8 text-[#16834B] mx-auto" />
          <p className="text-sm font-bold text-[#123B2A]">No active trade conversations yet</p>
          <p className="text-xs text-[#51635B] max-w-md mx-auto">
            Click &ldquo;Message Farmer&rdquo;, &ldquo;Message Buyer&rdquo;, or &ldquo;Message
            Shipper&rdquo; from any listing, quotation, order, or assigned transport run to begin
            a verified trade thread.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE2D8] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
          {/* Conversations List */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#DCE2D8] divide-y divide-[#E6ECE3] max-h-[520px] overflow-y-auto">
            {conversations.map((conv) => {
              const selected = activeConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                    selected ? 'bg-[#ECFDF5]' : 'hover:bg-[#F8F7F0]'
                  }`}
                >
                  <UserAvatar
                    name={conv.counterpartName}
                    avatarUrl={conv.counterpartAvatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#123B2A] truncate">
                        {conv.counterpartName}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#D97706] text-white text-[10px] font-mono font-bold">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-[#16834B] truncate mt-0.5">
                      {conv.subject}
                    </p>
                    <p className="text-[11px] text-[#51635B] truncate mt-0.5">
                      {conv.lastMessageSnippet || 'Thread opened — send first message'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Thread */}
          <div className="lg:col-span-8 flex flex-col justify-between bg-[#FAFBF9]">
            {activeConv ? (
              <>
                <div className="p-4 bg-white border-b border-[#DCE2D8] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      name={activeConv.counterpartName}
                      avatarUrl={activeConv.counterpartAvatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#123B2A] truncate">
                        {activeConv.counterpartName}
                      </p>
                      <p className="text-xs text-[#51635B] truncate">
                        {activeConv.subject} · Context:{' '}
                        {activeConv.contextType.replace(/_/g, ' ')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-4 space-y-3 max-h-[360px] overflow-y-auto">
                  {loadingThread ? (
                    <p className="text-xs text-[#51635B]">Loading messages...</p>
                  ) : threadMessages.length === 0 ? (
                    <p className="text-xs text-[#51635B]">
                      No messages in this trade thread yet. Send a message below to coordinate
                      terms, handover, or delivery timing.
                    </p>
                  ) : (
                    threadMessages.map((msg) => {
                      const isMine = msg.senderId === user.id;
                      const isHidden = msg.moderationStatus === 'flagged_hidden';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-xl px-4 py-2.5 text-xs space-y-1 border ${
                              isHidden
                                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] italic'
                                : isMine
                                  ? 'bg-[#123B2A] border-[#123B2A] text-white'
                                  : 'bg-white border-[#DCE2D8] text-[#202B27]'
                            }`}
                          >
                            <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                            <div
                              className={`flex items-center justify-between gap-3 text-[10px] ${
                                isMine ? 'text-[#A3C7B3]' : 'text-[#51635B]'
                              }`}
                            >
                              <span>
                                {msg.senderName} · {new Date(msg.createdAt).toLocaleTimeString()}
                                {isMine && msg.isRead ? ' · Read' : ''}
                              </span>
                              {!isMine && !isHidden && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReportingMsgId(msg.id);
                                    setReportReason('');
                                  }}
                                  className="inline-flex items-center gap-0.5 text-[#991B1B] hover:underline cursor-pointer"
                                >
                                  <Flag className="w-2.5 h-2.5" />
                                  <span>Report</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {reportingMsgId === msg.id && (
                            <div className="mt-2 p-2.5 rounded-lg bg-white border border-[#FECACA] flex flex-wrap items-center gap-2 max-w-[85%]">
                              <ShieldAlert className="w-3.5 h-3.5 text-[#991B1B]" />
                              <input
                                type="text"
                                placeholder="Reason for reporting (4+ chars)..."
                                value={reportReason}
                                onChange={(e) => setReportReason(e.target.value)}
                                className="px-2.5 py-1 text-xs rounded border border-[#DCE2D8] flex-1 min-w-[180px]"
                              />
                              <button
                                type="button"
                                onClick={() => setReportingMsgId(null)}
                                className="px-2 py-1 text-[11px] text-[#51635B] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReportMessage(msg.id)}
                                className="px-2.5 py-1 rounded bg-[#991B1B] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Submit Report
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleSend(e)}
                  className="p-3.5 bg-white border-t border-[#DCE2D8] flex items-center gap-2"
                >
                  <input
                    type="text"
                    required
                    maxLength={2000}
                    placeholder="Write a message about quantity, delivery timing, or payment reference..."
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftBody.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
