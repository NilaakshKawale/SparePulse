import React from 'react';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  PhoneCall,
  Truck,
  XCircle,
} from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { DispatchOrder, DispatchStatus, StockPing } from '../types/spare';

interface DispatchAndInboxProps {
  lang: Language;
  dispatches: DispatchOrder[];
  pings: StockPing[];
  onAdvanceDispatch: (id: string) => void;
  onRespondPing: (id: string, confirmed: boolean) => void;
}

const STEP_KEYS: DispatchStatus[] = [
  'requested',
  'confirmed_on_shelf',
  'runner_dispatched',
  'delivered_line_restarted',
];

export const DispatchAndInbox: React.FC<DispatchAndInboxProps> = ({
  lang,
  dispatches,
  pings,
  onAdvanceDispatch,
  onRespondPing,
}) => {
  const t = TRANSLATIONS[lang].dispatchPage;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left: Pickups & Deliveries */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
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

        <div className="space-y-3">
          {dispatches.map((d) => {
            const currentIdx = STEP_KEYS.indexOf(d.status);
            const savedInr = d.estimatedDowntimeCostPerHrInr * d.hoursSaved;

            return (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">
                        {t.orderPrefix} {d.id}
                      </span>
                      <span>· {d.createdAt}</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                      {d.partName} (×{d.quantity})
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.fromPrefix} {d.fromNodeName} · {d.etaMinutes} {t.minsAway}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 text-center">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-1">
                      <KeyRound className="h-3 w-3 text-amber-500" /> {t.pickupCode}
                    </div>
                    <div className="font-mono text-base font-extrabold text-slate-900 dark:text-slate-100">
                      {d.gatePassOtp}
                    </div>
                  </div>
                </div>

                {/* Simple 4-Step Progress Bar */}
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
                          className={`text-[11px] font-semibold ${
                            done ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {t.steps[stepKey]}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                    {t.lossAvoided} ₹{savedInr.toLocaleString('en-IN')}
                  </div>

                  {d.status !== 'delivered_line_restarted' ? (
                    <button
                      type="button"
                      onClick={() => onAdvanceDispatch(d.id)}
                      className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                    >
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
          })}
        </div>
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
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.createdAt}</span>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">
                    {p.partName} ({t.needQty(p.requestedQty)})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.askedPrefix} {p.nodeName} · {p.nodePhone}
                  </p>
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

              {p.status === 'pending_reply' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-auto">
                    {t.testReplyLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRespondPing(p.id, true)}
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
  );
};
