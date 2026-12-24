import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { Language } from '../i18n/translations';
import type { AuthUser, DecryptedPingMessage, StockPing } from '../types/spare';
import {
  decryptPingMessage,
  encryptPingMessage,
  exportChatTranscript,
} from '../utils/chatCrypto';

interface PingChatModalProps {
  ping: StockPing;
  currentUser: AuthUser | null;
  lang: Language;
  refreshSignal: number;
  onClose: () => void;
}

export function PingChatModal({
  ping,
  currentUser,
  lang,
  refreshSignal,
  onClose,
}: PingChatModalProps) {
  const [messages, setMessages] = useState<DecryptedPingMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [adminBlocked, setAdminBlocked] = useState(currentUser?.role === 'admin');
  const endRef = useRef<HTMLDivElement>(null);

  const isMr = lang === 'mr';

  const loadMessages = useCallback(async () => {
    if (currentUser?.role === 'admin') {
      setAdminBlocked(true);
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const { messages: encrypted } = await api.getPingMessages(ping.id);
      const decrypted = await Promise.all(
        encrypted.map(async (m) => {
          try {
            const text = await decryptPingMessage(ping, m.ciphertext, m.iv);
            return { ...m, text };
          } catch {
            return {
              ...m,
              text: isMr ? '[संदेश डिक्रिप्ट करता आला नाही]' : '[Unable to decrypt message]',
              decryptFailed: true,
            };
          }
        })
      );
      setMessages(decrypted);
      setAdminBlocked(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'E2EE_ADMIN_BLOCKED') {
        setAdminBlocked(true);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : isMr
              ? 'चॅट लोड करताना त्रुटी आली.'
              : 'Failed to load encrypted chat.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser?.role, isMr, ping]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages, refreshSignal]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || adminBlocked) return;

    setSending(true);
    setError(null);
    try {
      const encrypted = await encryptPingMessage(ping, text);
      await api.sendPingMessage(ping.id, encrypted);
      setDraft('');
      await loadMessages();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isMr
            ? 'संदेश पाठवता आला नाही.'
            : 'Could not send encrypted message.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleExport = () => {
    exportChatTranscript(ping, messages, lang);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/80 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                <Lock className="h-3.5 w-3.5" />
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {isMr ? 'एनक्रिप्टेड चॅट' : 'Encrypted Buyer–Seller Chat'}
              </h3>
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 shrink-0">
                AES-256-GCM
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
              {ping.partName} · {ping.nodeName} · {ping.id}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!adminBlocked && (
              <>
                <button
                  type="button"
                  onClick={() => void loadMessages()}
                  title={isMr ? 'रिफ्रेश करा' : 'Refresh chat'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  title={isMr ? 'चॅट निर्यात करा' : 'Export chat transcript'}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isMr ? 'निर्यात' : 'Export'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Pseudo / Encryption Notice Banner (always visible inside chat box) */}
        <div className="mx-4 mt-3 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="font-semibold">
              {isMr
                ? 'हा चॅट मुख्य अॅडमिनसाठीही एनक्रिप्टेड आहे.'
                : 'End-to-end encrypted — even for the Cluster Admin.'}
            </p>
            <p className="mt-0.5 text-[11px] opacity-90">
              {isMr
                ? 'सर्व संदेश पाठवण्यापूर्वी तुमच्या डिव्हाइसवरच AES-256-GCM ने एनक्रिप्ट केले जातात. सर्व्हरवर फक्त एनक्रिप्टेड डेटा जतन केला जातो—अॅडमिनसुद्धा हा संवाद वाचू शकत नाही.'
                : 'Messages are encrypted on your device with AES-256-GCM before leaving your browser. Only ciphertext is stored on the server—neither the server nor the Cluster Admin can read this chat.'}
            </p>
          </div>
        </div>

        {/* Chat Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 min-h-[220px]">
          {adminBlocked ? (
            <div className="flex flex-col items-center justify-center text-center py-8 px-4 space-y-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isMr ? 'अॅडमिन प्रवेश प्रतिबंधित (E2EE)' : 'Access Blocked for Admin (E2EE)'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {isMr
                  ? 'हा खरेदीदार-विक्रेता चॅट पूर्णपणे एनक्रिप्टेड आहे. गोपनीयतेसाठी मुख्य अॅडमिनलाही हे संदेश पाहण्याची किंवा पाठवण्याची परवानगी नाही.'
                  : 'This buyer–seller conversation is end-to-end encrypted. For privacy, even the Cluster Admin account cannot view, export, or send messages here.'}
              </p>
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {isMr ? 'एनक्रिप्टेड चॅट उघडत आहे...' : 'Decrypting chat history...'}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isMr ? 'अजून कोणताही संदेश नाही.' : 'No messages yet.'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isMr
                  ? 'पिकअप वेळ, काउंटर किंवा पार्टच्या स्थितीबद्दल सुरक्षितपणे चर्चा सुरू करा.'
                  : 'Start coordinating pickup timing, counter bay, or part condition securely.'}
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine =
                Boolean(currentUser?.tenantId && m.senderTenantId === currentUser.tenantId) ||
                m.senderUserId === currentUser?.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 px-1">
                    <span className="font-semibold">
                      {m.senderName} ({m.senderRole === 'seller' ? (isMr ? 'विक्रेता' : 'Seller') : isMr ? 'खरेदीदार' : 'Buyer'})
                    </span>
                    <span>·</span>
                    <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs ${
                      isMine
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200 dark:border-slate-700/80'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Composer */}
        {!adminBlocked && (
          <form
            onSubmit={handleSend}
            className="border-t border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 px-4 py-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isMr
                  ? 'एनक्रिप्टेड संदेश लिहा...'
                  : 'Type an encrypted message...'
              }
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? (isMr ? 'पाठवत...' : 'Sending...') : isMr ? 'पाठवा' : 'Send'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
