import React, { useState } from 'react';
import { Clock, MapPin, ShieldCheck, Truck, X } from 'lucide-react';
import type { DeliveryMode, MatchResult } from '../types/spare';

interface DispatchModalProps {
  match: MatchResult | null;
  onClose: () => void;
  onConfirmDispatch: (payload: {
    match: MatchResult;
    quantity: number;
    deliveryMode: DeliveryMode;
    downtimeCostPerHr: number;
  }) => void;
}

const DELIVERY_MODES: Array<{
  mode: DeliveryMode;
  label: string;
  etaOffset: number;
  desc: string;
}> = [
  {
    mode: 'Factory Runner (Own Bike)',
    label: 'Send my own rider (Fastest)',
    etaOffset: 0,
    desc: 'Your staff picks it up right away using a 4-digit pickup code.',
  },
  {
    mode: 'Hyperlocal Porter Van',
    label: 'Book a local delivery bike / van',
    etaOffset: 6,
    desc: 'We call a nearby delivery rider to pick it up and bring it to your gate.',
  },
  {
    mode: 'Dealer Express',
    label: 'Ask the shop to deliver it',
    etaOffset: 4,
    desc: 'The shop sends their own delivery person to your factory.',
  },
];

export const DispatchModal: React.FC<DispatchModalProps> = ({
  match,
  onClose,
  onConfirmDispatch,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    'Factory Runner (Own Bike)'
  );
  const [downtimeCostPerHr, setDowntimeCostPerHr] = useState(40000);

  if (!match) return null;

  const selectedModeMeta =
    DELIVERY_MODES.find((d) => d.mode === deliveryMode) || DELIVERY_MODES[0];
  const totalEta = match.node.etaMinutes + selectedModeMeta.etaOffset;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Arrange Quick Pickup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-indigo-700">
                {match.node.type}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                <Clock className="h-3.5 w-3.5" />
                Ready in ~{totalEta} mins
              </span>
            </div>
            <div className="mt-1 text-base font-bold text-slate-900">
              {match.listing.partName}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              {match.node.name} ({match.node.distanceKm} km · {match.node.plot})
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                How many do you need? (max {match.listing.quantity})
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, match.listing.quantity)}
                value={quantity}
                onChange={(e) =>
                  setQuantity(
                    Math.max(1, Math.min(match.listing.quantity, Number(e.target.value) || 1))
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Stopped machine loss per hr (₹)
              </label>
              <input
                type="number"
                step={5000}
                min={5000}
                value={downtimeCostPerHr}
                onChange={(e) => setDowntimeCostPerHr(Math.max(5000, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Who will collect it?
            </label>
            <div className="space-y-2">
              {DELIVERY_MODES.map((opt) => (
                <label
                  key={opt.mode}
                  className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                    deliveryMode === opt.mode
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="deliveryMode"
                    checked={deliveryMode === opt.mode}
                    onChange={() => setDeliveryMode(opt.mode)}
                    className="mt-0.5"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{opt.label}</span>
                      <span className="text-xs font-bold text-emerald-700">
                        {match.node.etaMinutes + opt.etaOffset} mins
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              You&apos;ll get a 4-digit <strong>Pickup Code</strong> to show at the gate or
              counter — no long paperwork needed.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirmDispatch({
                  match,
                  quantity,
                  deliveryMode,
                  downtimeCostPerHr,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Truck className="h-4 w-4" />
              Confirm Pickup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
