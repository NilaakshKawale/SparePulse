import React from 'react';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  PhoneCall,
  Truck,
  XCircle,
} from 'lucide-react';
import type { DispatchOrder, DispatchStatus, StockPing } from '../types/spare';

interface DispatchAndInboxProps {
  dispatches: DispatchOrder[];
  pings: StockPing[];
  onAdvanceDispatch: (id: string) => void;
  onRespondPing: (id: string, confirmed: boolean) => void;
}

const STATUS_STEPS: Array<{ key: DispatchStatus; label: string }> = [
  { key: 'requested', label: 'Requested' },
  { key: 'confirmed_on_shelf', label: 'Confirmed' },
  { key: 'runner_dispatched', label: 'On the Way' },
  { key: 'delivered_line_restarted', label: 'Delivered' },
];

const NEXT_BUTTON_LABEL: Record<DispatchStatus, string> = {
  requested: 'Mark Confirmed',
  confirmed_on_shelf: 'Mark On the Way',
  runner_dispatched: 'Mark Delivered',
  delivered_line_restarted: 'Delivered',
};

export const DispatchAndInbox: React.FC<DispatchAndInboxProps> = ({
  dispatches,
  pings,
  onAdvanceDispatch,
  onRespondPing,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left: Pickups & Deliveries */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Truck className="h-5 w-5 text-indigo-600" />
              Your Pickups & Deliveries
            </h2>
            <p className="text-xs text-slate-500">
              Show the 4-digit Pickup Code when collecting the part
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700">
            {dispatches.length}
          </span>
        </div>

        <div className="space-y-3">
          {dispatches.map((d) => {
            const currentIdx = STATUS_STEPS.findIndex((s) => s.key === d.status);
            const savedInr = d.estimatedDowntimeCostPerHrInr * d.hoursSaved;

            return (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-indigo-700">Order {d.id}</span>
                      <span>· {d.createdAt}</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {d.partName} (×{d.quantity})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      From: {d.fromNodeName} · {d.etaMinutes} mins away
                    </p>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-center">
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-center gap-1">
                      <KeyRound className="h-3 w-3 text-amber-500" /> Pickup Code
                    </div>
                    <div className="font-mono text-base font-extrabold text-slate-900">
                      {d.gatePassOtp}
                    </div>
                  </div>
                </div>

                {/* Simple 4-Step Progress Bar */}
                <div className="grid grid-cols-4 gap-2">
                  {STATUS_STEPS.map((step, idx) => {
                    const done = idx <= currentIdx;
                    return (
                      <div key={step.key} className="space-y-1">
                        <div
                          className={`h-2 rounded-full ${
                            done ? 'bg-emerald-500' : 'bg-slate-200'
                          }`}
                        />
                        <div
                          className={`text-[11px] font-semibold ${
                            done ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {step.label}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <div className="text-xs text-emerald-800 font-semibold">
                    Loss avoided: ₹{savedInr.toLocaleString('en-IN')}
                  </div>

                  {d.status !== 'delivered_line_restarted' ? (
                    <button
                      type="button"
                      onClick={() => onAdvanceDispatch(d.id)}
                      className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      {NEXT_BUTTON_LABEL[d.status]} →
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> Part Delivered
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Stock Confirmations (Storekeeper Replies) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-amber-500" />
              Availability Checks
            </h2>
            <p className="text-xs text-slate-500">
              Quick replies from nearby stores before you send someone
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-800">
            {pings.filter((p) => p.status === 'pending_reply').length} Waiting
          </span>
        </div>

        <div className="space-y-3">
          {pings.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs text-slate-500">{p.createdAt}</span>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900">
                    {p.partName} (Need {p.requestedQty})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Asked: {p.nodeName} · {p.nodePhone}
                  </p>
                </div>

                {p.status === 'pending_reply' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 shrink-0">
                    <Clock className="h-3.5 w-3.5" /> Waiting
                  </span>
                )}
                {p.status === 'confirmed_held' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Kept Aside ({p.holdExpiresInMins}m)
                  </span>
                )}
                {p.status === 'out_of_stock' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800 shrink-0">
                    <XCircle className="h-3.5 w-3.5" /> Out of Stock
                  </span>
                )}
              </div>

              {p.replyNote && (
                <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs text-slate-700">
                  <strong>Reply:</strong> {p.replyNote}
                </div>
              )}

              {p.status === 'pending_reply' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500 mr-auto">
                    Test storekeeper reply:
                  </span>
                  <button
                    type="button"
                    onClick={() => onRespondPing(p.id, true)}
                    className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Yes, I Have It
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondPing(p.id, false)}
                    className="rounded-xl border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Out of Stock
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
