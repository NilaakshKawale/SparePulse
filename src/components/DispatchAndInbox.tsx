import React, { useCallback, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  KeyRound,
  Lock,
  MessageSquareLock,
  PhoneCall,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { PingChatModal } from './PingChatModal';
import type {
  AuthUser,
  DispatchOrder,
  DispatchStatus,
  IndustrialNode,
  StockPing,
} from '../types/spare';

interface DispatchAndInboxProps {
  lang: Language;
  privacyMode?: boolean;
  currentUser: AuthUser;
  nodes?: IndustrialNode[];
  dispatches: DispatchOrder[];
  pings: StockPing[];
  onAdvanceDispatch: (id: string) => void;
  onVerifyDispatchCode: (
    id: string,
    codeType: 'pickup' | 'delivery',
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRespondPing: (id: string, confirmed: boolean) => Promise<boolean> | boolean | void;
  chatRefreshSignal?: number;
}

type HistoryFilter = 'all' | 'buyer' | 'seller' | 'completed' | 'active';

const STEP_KEYS: DispatchStatus[] = [
  'requested',
  'confirmed_on_shelf',
  'runner_dispatched',
  'delivered_line_restarted',
];

function formatEventTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const DispatchAndInbox: React.FC<DispatchAndInboxProps> = ({
  lang,
  privacyMode = false,
  currentUser,
  nodes = [],
  dispatches,
  pings,
  onAdvanceDispatch,
  onVerifyDispatchCode,
  onRespondPing,
  chatRefreshSignal = 0,
}) => {
  const t = TRANSLATIONS[lang].dispatchPage;

  // Per-order code inputs & error state keyed by `${orderId}:${codeType}`
  const [codeInputs, setCodeInputs] = useState<Record<string, string>>({});
  const [codeErrors, setCodeErrors] = useState<Record<string, string>>({});
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [activeChatPingId, setActiveChatPingId] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<string>>(
    () => new Set()
  );

  const isAdmin = currentUser.role === 'admin';
  const activeChatPing = useMemo(
    () => (activeChatPingId ? pings.find((p) => p.id === activeChatPingId) || null : null),
    [activeChatPingId, pings]
  );

  const isBuyerOf = useCallback(
    (d: DispatchOrder): boolean =>
      Boolean(
        (currentUser.tenantId && d.buyerTenantId === currentUser.tenantId) ||
          (d.buyerUserId && d.buyerUserId === currentUser.id)
      ),
    [currentUser.tenantId, currentUser.id]
  );

  const isSellerOf = useCallback(
    (d: DispatchOrder): boolean =>
      Boolean(currentUser.tenantId && d.supplierTenantId === currentUser.tenantId),
    [currentUser.tenantId]
  );

  const buyerOrders = useMemo(() => {
    if (isAdmin) return dispatches;
    return dispatches.filter(isBuyerOf);
  }, [dispatches, isAdmin, isBuyerOf]);

  const sellerOrders = useMemo(() => {
    if (isAdmin) return dispatches;
    return dispatches.filter(isSellerOf);
  }, [dispatches, isAdmin, isSellerOf]);

  const filteredHistory = useMemo(() => {
    return dispatches.filter((d) => {
      if (historyFilter === 'buyer') return isAdmin || isBuyerOf(d);
      if (historyFilter === 'seller') return isAdmin || isSellerOf(d);
      if (historyFilter === 'completed') return d.status === 'delivered_line_restarted';
      if (historyFilter === 'active') return d.status !== 'delivered_line_restarted';
      return true;
    });
  }, [dispatches, historyFilter, isAdmin, isBuyerOf, isSellerOf]);

  const toggleTimeline = (id: string) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleVerify = async (
    orderId: string,
    codeType: 'pickup' | 'delivery',
    inputKey: string
  ) => {
    const raw = (codeInputs[inputKey] || '').trim();
    if (!/^\d{4}$/.test(raw)) {
      setCodeErrors((prev) => ({ ...prev, [inputKey]: t.codeErrorFormat }));
      return;
    }
    setCodeErrors((prev) => {
      const next = { ...prev };
      delete next[inputKey];
      return next;
    });
    setVerifyingKey(inputKey);
    const res = await onVerifyDispatchCode(orderId, codeType, raw);
    setVerifyingKey(null);
    if (!res.ok) {
      setCodeErrors((prev) => ({
        ...prev,
        [inputKey]: res.error || t.codeErrorFormat,
      }));
    } else {
      setCodeInputs((prev) => {
        const next = { ...prev };
        delete next[inputKey];
        return next;
      });
    }
  };

  const renderOrderCard = (d: DispatchOrder, perspective: 'buyer' | 'seller') => {
    const currentIdx = STEP_KEYS.indexOf(d.status);
    const savedInr = d.estimatedDowntimeCostPerHrInr * d.hoursSaved;
    const isCompleted = d.status === 'delivered_line_restarted';
    const bothVerified = d.pickupCodeVerified && d.deliveryCodeVerified;
    const isNextDeliver = d.status === 'runner_dispatched';
    const advanceBlocked = isNextDeliver && !bothVerified;

    const canVerifyPickup = isAdmin || isSellerOf(d);
    const canVerifyDelivery = isAdmin || isBuyerOf(d);

    const pickupKey = `${perspective}:${d.id}:pickup`;
    const deliveryKey = `${perspective}:${d.id}:delivery`;

    return (
      <div
        key={`${perspective}-${d.id}`}
        className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-3"
      >
        {/* Header with Buyer / Seller tag */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                  perspective === 'buyer'
                    ? 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {perspective === 'buyer' ? (
                  <ShoppingBag className="h-3 w-3" />
                ) : (
                  <Store className="h-3 w-3" />
                )}
                {perspective === 'buyer' ? t.buyerTag : t.sellerTag}
              </span>
              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                {t.orderPrefix} {d.id}
              </span>
              <span>· {d.createdAt}</span>
            </div>
            <h4 className="mt-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {d.partName} (×{d.quantity})
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {perspective === 'buyer' ? (
                <>
                  {t.sellerPrefix} <strong>{privacyMode ? 'Factory XYZ' : d.fromNodeName}</strong> · {d.etaMinutes}{' '}
                  {t.minsAway}
                </>
              ) : (
                <>
                  {t.buyerPrefix}{' '}
                  <strong>{privacyMode ? 'Factory XYZ' : (d.buyerName || 'Buyer Plant')}</strong> · {d.deliveryMode}
                </>
              )}
            </p>
            {(() => {
              const matchedNode = nodes.find(
                (n) => n.name === (perspective === 'buyer' ? d.fromNodeName : d.buyerName)
              );
              if (!matchedNode) return null;
              return (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Owner: <span className="font-semibold text-slate-700 dark:text-slate-200">{matchedNode.contactPerson}</span> ·{' '}
                  <span className="font-mono">{matchedNode.phone}</span>
                </p>
              );
            })()}
          </div>
        </div>

        {/* Dual 4-digit Codes Box */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Pickup Code (Seller verifies) */}
          <div
            className={`rounded-xl border p-2.5 space-y-1.5 ${
              d.pickupCodeVerified
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <KeyRound className="h-3 w-3 text-amber-500" />
                {t.pickupCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  d.pickupCodeVerified
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                }`}
              >
                {d.pickupCodeVerified ? (
                  <>
                    <CheckCircle2 className="h-2.5 w-2.5" /> {t.verifiedBadge}
                  </>
                ) : (
                  t.pendingBadge
                )}
              </span>
            </div>

            <div className="font-mono text-base font-extrabold tracking-widest text-slate-900 dark:text-slate-100">
              {d.gatePassOtp}
            </div>

            {d.pickupCodeVerified ? (
              <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                {d.pickupVerifiedBy ? t.verifiedBy(d.pickupVerifiedBy) : t.verifiedBadge}
              </div>
            ) : canVerifyPickup && (perspective === 'seller' || isAdmin) ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder={t.codePlaceholder}
                    value={codeInputs[pickupKey] || ''}
                    onChange={(e) =>
                      setCodeInputs((prev) => ({
                        ...prev,
                        [pickupKey]: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    className="w-full min-w-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={verifyingKey === pickupKey}
                    onClick={() => void handleVerify(d.id, 'pickup', pickupKey)}
                    className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    {t.verifyBtn}
                  </button>
                </div>
                {codeErrors[pickupKey] && (
                  <p className="text-[10px] font-medium text-red-600 dark:text-red-400">
                    {codeErrors[pickupKey]}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t.awaitingRoleVerify('seller')}
              </div>
            )}
          </div>

          {/* Delivery Code (Buyer verifies) */}
          <div
            className={`rounded-xl border p-2.5 space-y-1.5 ${
              d.deliveryCodeVerified
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-indigo-500" />
                {t.deliveryCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  d.deliveryCodeVerified
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300'
                    : 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300'
                }`}
              >
                {d.deliveryCodeVerified ? (
                  <>
                    <CheckCircle2 className="h-2.5 w-2.5" /> {t.verifiedBadge}
                  </>
                ) : (
                  t.pendingBadge
                )}
              </span>
            </div>

            <div className="font-mono text-base font-extrabold tracking-widest text-slate-900 dark:text-slate-100">
              {d.deliveryOtp}
            </div>

            {d.deliveryCodeVerified ? (
              <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                {d.deliveryVerifiedBy ? t.verifiedBy(d.deliveryVerifiedBy) : t.verifiedBadge}
              </div>
            ) : canVerifyDelivery && (perspective === 'buyer' || isAdmin) ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder={t.codePlaceholder}
                    value={codeInputs[deliveryKey] || ''}
                    onChange={(e) =>
                      setCodeInputs((prev) => ({
                        ...prev,
                        [deliveryKey]: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    className="w-full min-w-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={verifyingKey === deliveryKey}
                    onClick={() => void handleVerify(d.id, 'delivery', deliveryKey)}
                    className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {t.verifyBtn}
                  </button>
                </div>
                {codeErrors[deliveryKey] && (
                  <p className="text-[10px] font-medium text-red-600 dark:text-red-400">
                    {codeErrors[deliveryKey]}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t.awaitingRoleVerify('buyer')}
              </div>
            )}
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-2">
          {STEP_KEYS.map((stepKey, idx) => {
            const done = idx <= currentIdx;
            return (
              <div key={stepKey} className="space-y-1">
                <div
                  className={`h-2 rounded-full ${
                    done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
                <div
                  className={`text-[10px] sm:text-[11px] font-semibold ${
                    done
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {t.steps[stepKey]}
                </div>
              </div>
            );
          })}
        </div>

        {/* Dual-code lock hint + Action button */}
        {!isCompleted && isNextDeliver && (
          <div
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
              bothVerified
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            {bothVerified ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Lock className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{bothVerified ? t.readyToCloseHint : t.bothCodesRequiredHint}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80">
          <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
            {t.lossAvoided} ₹{savedInr.toLocaleString('en-IN')}
          </div>

          {!isCompleted ? (
            <button
              type="button"
              disabled={advanceBlocked}
              title={advanceBlocked ? t.bothCodesRequiredHint : undefined}
              onClick={() => onAdvanceDispatch(d.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                advanceBlocked
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer'
              }`}
            >
              {advanceBlocked && <Lock className="h-3 w-3" />}
              {t.nextLabels[d.status]} →
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> {t.partDelivered}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {isAdmin ? (
        /* Admin View: Ongoing & Incomplete Deliveries on top (above Overall Delivery & Pickup History) */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Truck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                {lang === 'mr' ? 'सुरू असलेल्या आणि अपूर्ण डिलिव्हरी' : 'Ongoing & Incomplete Deliveries'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'mr'
                  ? 'सर्व कारखाने आणि दुकानांमधील सध्या सुरू असलेल्या ऑर्डर्स'
                  : 'All active and in-progress pickups & deliveries across the cluster'}
              </p>
            </div>
            <span className="rounded-full bg-indigo-100 dark:bg-indigo-950/80 px-3 py-0.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
              {dispatches.filter((d) => d.status !== 'delivered_line_restarted').length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dispatches
              .filter((d) => d.status !== 'delivered_line_restarted')
              .map((d) => {
                const buyerNode = nodes.find((n) => n.name === d.buyerName);
                const sellerNode = nodes.find((n) => n.name === d.fromNodeName);
                return (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] text-slate-400">
                          {d.id} · {d.createdAt} · {d.deliveryMode} ({d.etaMinutes}m / {d.distanceKm} km)
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          {d.partName} <span className="text-slate-500 font-normal">(×{d.quantity})</span>
                        </h3>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
                        {d.status === 'runner_dispatched'
                          ? 'On the Way'
                          : d.status === 'confirmed_on_shelf'
                            ? 'Confirmed'
                            : 'Requested'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-700/70">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400">Buyer</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{privacyMode ? 'Factory XYZ' : (d.buyerName || 'Buyer Plant')}</div>
                        {buyerNode && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {buyerNode.plot} · {buyerNode.contactPerson} ({buyerNode.phone})
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Seller</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{privacyMode ? 'Factory XYZ' : d.fromNodeName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {d.fromPlot}
                          {sellerNode ? ` · ${sellerNode.contactPerson} (${sellerNode.phone})` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700/70 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">
                        Pickup: <strong className="font-mono">{d.gatePassOtp}</strong> ({d.pickupCodeVerified ? 'Verified' : 'Pending'}) · Delivery: <strong className="font-mono">{d.deliveryOtp}</strong> ({d.deliveryCodeVerified ? 'Verified' : 'Pending'})
                      </span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Est. Loss Avoided: ₹{(d.estimatedDowntimeCostPerHrInr * d.hoursSaved).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      ) : (
        /* Factory / Store View: Completed Deliveries Diary + In Progress / On the Way */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left: Completed Deliveries Diary Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  {lang === 'mr' ? 'पूर्ण झालेल्या डिलिव्हरी (डायरी)' : 'Completed Deliveries Diary'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'mr'
                    ? 'खरेदीदार, विक्रेता आणि डिलिव्हर झालेल्या पार्ट्सची नोंद'
                    : 'Your factory completed deliveries with Buyer & Seller details'}
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-3 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                {dispatches.filter((d) => d.status === 'delivered_line_restarted').length}
              </span>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700/80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase text-[11px] border-b border-slate-200 dark:border-slate-700/80">
                  <tr>
                    <th className="px-3 py-2.5">Order / Part</th>
                    <th className="px-3 py-2.5">Buyer</th>
                    <th className="px-3 py-2.5">Seller</th>
                    <th className="px-3 py-2.5 text-right">Saved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dispatches
                    .filter((d) => d.status === 'delivered_line_restarted')
                    .map((d) => {
                      const savedInr = d.estimatedDowntimeCostPerHrInr * d.hoursSaved;
                      return (
                        <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5">
                            <div className="font-mono text-[10px] text-slate-400">{d.id} · {d.createdAt}</div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {d.partName} <span className="text-slate-500">(×{d.quantity})</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                            {privacyMode ? 'Factory XYZ' : (d.buyerName || 'Buyer Plant')}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                            {privacyMode ? 'Factory XYZ' : d.fromNodeName}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            ₹{savedInr.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: In Progress / On the Way Diary Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Truck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  {lang === 'mr' ? 'प्रगतीपथावर / ऑन द वे डिलिव्हरी' : 'In Progress / On the Way'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'mr'
                    ? 'सध्या सुरू असलेल्या ऑर्डर्स, खरेदीदार, विक्रेता आणि स्थिती'
                    : 'Your active orders currently in progress or on the way'}
                </p>
              </div>
              <span className="rounded-full bg-indigo-100 dark:bg-indigo-950/80 px-3 py-0.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                {dispatches.filter((d) => d.status !== 'delivered_line_restarted').length}
              </span>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700/80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase text-[11px] border-b border-slate-200 dark:border-slate-700/80">
                  <tr>
                    <th className="px-3 py-2.5">Order / Part</th>
                    <th className="px-3 py-2.5">Buyer</th>
                    <th className="px-3 py-2.5">Seller</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dispatches
                    .filter((d) => d.status !== 'delivered_line_restarted')
                    .map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[10px] text-slate-400">{d.id} · {d.etaMinutes}m ETA</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {d.partName} <span className="text-slate-500">(×{d.quantity})</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          {privacyMode ? 'Factory XYZ' : (d.buyerName || 'Buyer Plant')}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          {privacyMode ? 'Factory XYZ' : d.fromNodeName}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            {d.status === 'runner_dispatched'
                              ? 'On the Way'
                              : d.status === 'confirmed_on_shelf'
                                ? 'Confirmed'
                                : 'Requested'}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Original 2-column grid: Pickups & Deliveries (Buyer / Seller) + Availability Checks (hidden for Admin) */}
      {!isAdmin && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Left: Pickups & Deliveries split into Buyer & Seller */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Truck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                {t.pickupsTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.pickupsSub}</p>
            </div>
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
              {dispatches.length}
            </span>
          </div>

          {/* Buyer Subsection */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-sky-100 dark:border-sky-900/60 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 dark:bg-sky-950/80 border border-sky-200 dark:border-sky-800 px-2.5 py-0.5 text-xs font-bold text-sky-800 dark:text-sky-300">
                    <ShoppingBag className="h-3.5 w-3.5" />
                    {t.buyerSectionTitle}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.buyerSectionSub}
                </p>
              </div>
              <span className="rounded-full bg-sky-50 dark:bg-sky-950/60 px-2.5 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                {buyerOrders.length}
              </span>
            </div>

            {buyerOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.emptyBuyer}
              </div>
            ) : (
              <div className="space-y-3">
                {buyerOrders.map((d) => renderOrderCard(d, 'buyer'))}
              </div>
            )}
          </section>

          {/* Seller Subsection */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between border-b border-amber-100 dark:border-amber-900/60 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <Store className="h-3.5 w-3.5" />
                    {t.sellerSectionTitle}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.sellerSectionSub}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                {sellerOrders.length}
              </span>
            </div>

            {sellerOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.emptySeller}
              </div>
            ) : (
              <div className="space-y-3">
                {sellerOrders.map((d) => renderOrderCard(d, 'seller'))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Stock Confirmations (Storekeeper Replies) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <PhoneCall className="h-5 w-5 text-amber-500" />
                {t.checksTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.checksSub}</p>
            </div>
            <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 px-3 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
              {t.waitingBadge(pings.filter((p) => p.status === 'pending_reply').length)}
            </span>
          </div>

          <div className="space-y-3">
            {pings.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {p.createdAt}
                    </span>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">
                      {p.partName} ({t.needQty(p.requestedQty)})
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.askedPrefix} {p.nodeName} · {p.nodePhone}
                    </p>
                    {(() => {
                      const matchedNode = nodes.find((n) => n.name === p.nodeName);
                      if (!matchedNode) return null;
                      return (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Owner: <span className="font-semibold text-slate-700 dark:text-slate-200">{matchedNode.contactPerson}</span> ·{' '}
                          <span className="font-mono">{matchedNode.phone}</span>
                        </p>
                      );
                    })()}
                  </div>

                  {p.status === 'pending_reply' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/80 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                      <Clock className="h-3.5 w-3.5" /> {t.statusWaiting}
                    </span>
                  )}
                  {p.status === 'confirmed_held' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />{' '}
                      {t.statusHeld(p.holdExpiresInMins)}
                    </span>
                  )}
                  {p.status === 'out_of_stock' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 dark:bg-red-950/70 px-2.5 py-1 text-xs font-semibold text-red-800 dark:text-red-300 shrink-0">
                      <XCircle className="h-3.5 w-3.5" /> {t.statusOut}
                    </span>
                  )}
                </div>

                {p.replyNote && (
                  <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
                    <strong>{t.replyPrefix}</strong> {p.replyNote}
                  </div>
                )}

                {p.status === 'confirmed_held' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      <Lock className="h-3 w-3" />
                      {lang === 'mr'
                        ? 'अॅडमिनसाठीही एनक्रिप्टेड चॅट उपलब्ध'
                        : 'End-to-end encrypted chat (hidden from Admin)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveChatPingId(p.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <MessageSquareLock className="h-3.5 w-3.5" />
                      {lang === 'mr' ? 'एनक्रिप्टेड चॅट उघडा' : 'Open Encrypted Chat'}
                    </button>
                  </div>
                )}

                {p.status === 'pending_reply' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-slate-500 dark:text-slate-400 mr-auto">
                      {t.testReplyLabel}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await onRespondPing(p.id, true);
                        if (ok !== false) {
                          setActiveChatPingId(p.id);
                        }
                      }}
                      className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      {t.yesHaveIt}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondPing(p.id, false)}
                      className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
                    >
                      {t.outOfStockBtn}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Full-Width Delivery & Pickup History under the entire Orders & Replies section */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              {t.historyTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.historySub} · {t.historyCount(filteredHistory.length)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
            {(['all', 'buyer', 'seller', 'completed', 'active'] as HistoryFilter[]).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHistoryFilter(f)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    historyFilter === f
                      ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.historyFilters[f]}
                </button>
              )
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.historyEmpty}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-[11px] uppercase border-b border-slate-200 dark:border-slate-700/80">
                <tr>
                  <th className="px-4 py-2.5">{t.historyCols.order}</th>
                  <th className="px-4 py-2.5">{t.historyCols.role}</th>
                  <th className="px-4 py-2.5">{t.historyCols.codes}</th>
                  <th className="px-4 py-2.5">{t.historyCols.status}</th>
                  <th className="px-4 py-2.5">{t.historyCols.saved}</th>
                  <th className="px-4 py-2.5 text-right">{t.historyCols.timeline}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.map((d) => {
                  const savedInr = d.estimatedDowntimeCostPerHrInr * d.hoursSaved;
                  const expanded = expandedHistoryIds.has(d.id);
                  const roleIsBuyer = isBuyerOf(d);
                  const roleIsSeller = isSellerOf(d);
                  const events = d.history || [];

                  return (
                    <React.Fragment key={`hist-${d.id}`}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            {d.id}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                            {d.partName} (×{d.quantity})
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {d.deliveryMode} · {d.createdAt}
                          </div>
                        </td>

                        <td className="px-4 py-3 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 dark:bg-sky-950/80 border border-sky-200 dark:border-sky-800 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                              <ShoppingBag className="h-2.5 w-2.5" />
                              {t.buyerTag}
                            </span>
                            <span className="text-xs text-slate-700 dark:text-slate-300">
                              {privacyMode ? 'Factory XYZ' : (d.buyerName || 'Buyer Plant')}
                              {roleIsBuyer ? ' (You)' : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                              <Store className="h-2.5 w-2.5" />
                              {t.sellerTag}
                            </span>
                            <span className="text-xs text-slate-700 dark:text-slate-300">
                              {privacyMode ? 'Factory XYZ' : d.fromNodeName}
                              {roleIsSeller ? ' (You)' : ''}
                            </span>
                            {(() => {
                              const matchedNode = nodes.find((n) => n.name === d.fromNodeName);
                              if (!matchedNode) return null;
                              return (
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                  Owner: {matchedNode.contactPerson} · {matchedNode.phone}
                                </span>
                              );
                            })()}
                          </div>
                        </td>

                        <td className="px-4 py-3 space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-mono font-bold mr-1.5 whitespace-nowrap bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                            <KeyRound className="h-3 w-3 text-amber-500" />
                            <span>{t.pickupCode}: {d.gatePassOtp}</span>
                            {d.pickupCodeVerified ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 text-amber-500" />
                            )}
                          </div>
                          <div className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-mono font-bold whitespace-nowrap bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                            <ShieldCheck className="h-3 w-3 text-indigo-500" />
                            <span>{t.deliveryCode}: {d.deliveryOtp}</span>
                            {d.deliveryCodeVerified ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 text-sky-500" />
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {d.status === 'delivered_line_restarted' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t.steps[d.status]}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                              <Truck className="h-3.5 w-3.5" />
                              {t.steps[d.status]}
                            </span>
                          )}
                          {d.deliveredAt && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {formatEventTime(d.deliveredAt)}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          ₹{savedInr.toLocaleString('en-IN')}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleTimeline(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            {expanded ? (
                              <>
                                {t.hideTimeline}
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                {t.viewTimeline} ({events.length})
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                          <td colSpan={6} className="px-5 py-3">
                            <div className="space-y-2 border-l-2 border-indigo-200 dark:border-indigo-800 pl-4">
                              {events.map((ev) => (
                                <div
                                  key={ev.id}
                                  className="flex flex-wrap items-start justify-between gap-2 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                          ev.actorRole === 'buyer'
                                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300'
                                            : ev.actorRole === 'seller'
                                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                        }`}
                                      >
                                        {ev.actorRole}
                                      </span>
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        {ev.actorName}
                                      </span>
                                      <span className="text-slate-600 dark:text-slate-400">
                                        — {ev.note}
                                      </span>
                                    </div>
                                  </div>
                                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                    {formatEventTime(ev.createdAt)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeChatPing && (
        <PingChatModal
          ping={activeChatPing}
          currentUser={currentUser}
          lang={lang}
          refreshSignal={chatRefreshSignal}
          onClose={() => setActiveChatPingId(null)}
        />
      )}
    </div>
  );
};
