import React, { useState } from 'react';
import { Clock, MapPin, ShieldCheck, Truck, X } from 'lucide-react';
import { TRANSLATIONS, translateNodeType, type Language } from '../i18n/translations';
import type { DeliveryMode, MatchResult } from '../types/spare';

interface DispatchModalProps {
  lang: Language;
  match: MatchResult | null;
  onClose: () => void;
  onConfirmDispatch: (payload: {
    match: MatchResult;
    quantity: number;
    deliveryMode: DeliveryMode;
    downtimeCostPerHr: number;
  }) => void;
}

const DELIVERY_MODES: Array<{ mode: DeliveryMode; etaOffset: number }> = [
  { mode: 'Factory Runner (Own Bike)', etaOffset: 0 },
  { mode: 'Hyperlocal Porter Van', etaOffset: 6 },
  { mode: 'Dealer Express', etaOffset: 4 },
];

export const DispatchModal: React.FC<DispatchModalProps> = ({
  lang,
  match,
  onClose,
  onConfirmDispatch,
}) => {
  const t = TRANSLATIONS[lang].modal;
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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between shrink-0 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-5 py-4">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{t.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {translateNodeType(lang, match.node.type)}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <Clock className="h-3.5 w-3.5" />
                {t.readyIn(totalEta)}
              </span>
            </div>
            <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
              {match.listing.partName}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              {match.node.name} ({match.node.distanceKm} km · {match.node.plot})
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.qtyLabel(match.listing.quantity)}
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
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.lossLabel}
              </label>
              <input
                type="number"
                step={5000}
                min={5000}
                value={downtimeCostPerHr}
                onChange={(e) => setDowntimeCostPerHr(Math.max(5000, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {t.whoCollects}
            </label>
            <div className="space-y-2">
              {DELIVERY_MODES.map((opt) => {
                const modeInfo = t.modes[opt.mode];
                return (
                  <label
                    key={opt.mode}
                    className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                      deliveryMode === opt.mode
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                        : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {modeInfo.label}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {match.node.etaMinutes + opt.etaOffset} {t.minsUnit}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{modeInfo.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              {t.otpHelperPrefix} <strong>{t.otpHelperBold}</strong> {t.otpHelperSuffix}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t.cancel}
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
              {t.confirm}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
