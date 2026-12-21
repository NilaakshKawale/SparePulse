import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Clock,
  MapPin,
  Phone,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  TRANSLATIONS,
  translateNodeType,
  translateZone,
  type Language,
} from '../i18n/translations';
import type { IndustrialNode, SparePartListing } from '../types/spare';

interface ClusterMapGrowthProps {
  lang: Language;
  nodes: IndustrialNode[];
  listings: SparePartListing[];
  focusedNodeId?: string;
}

export const ClusterMapGrowth: React.FC<ClusterMapGrowthProps> = ({
  lang,
  nodes,
  listings,
  focusedNodeId,
}) => {
  const t = TRANSLATIONS[lang].mapGrowth;
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    focusedNodeId || nodes[0]?.id || ''
  );
  const [activePhase, setActivePhase] = useState<number>(1);

  const countByNode = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of listings) {
      counts[l.nodeId] = (counts[l.nodeId] || 0) + 1;
    }
    return counts;
  }, [listings]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];
  const phase = t.phases.find((p) => p.id === activePhase) || t.phases[0];

  return (
    <div className="space-y-6">
      {/* Map + Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                {t.mapTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.mapSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> {t.legendPlant}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> {t.legendFactory}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> {t.legendDealer}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> {t.legendRepair}
              </span>
            </div>
          </div>

          <div className="relative rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-900 overflow-hidden">
            <svg viewBox="0 0 1000 520" className="w-full h-auto block">
              <rect
                x="60"
                y="90"
                width="420"
                height="280"
                rx="24"
                fill="rgba(16, 185, 129, 0.08)"
                stroke="rgba(16, 185, 129, 0.3)"
                strokeDasharray="6 6"
              />
              <text x="80" y="120" fill="#6ee7b7" fontSize="14" fontWeight="700">
                {t.zoneHingna}
              </text>

              <rect
                x="550"
                y="95"
                width="270"
                height="210"
                rx="24"
                fill="rgba(56, 189, 248, 0.08)"
                stroke="rgba(56, 189, 248, 0.3)"
                strokeDasharray="6 6"
              />
              <text x="570" y="125" fill="#7dd3fc" fontSize="14" fontWeight="700">
                {t.zoneMihan}
              </text>

              <rect
                x="720"
                y="335"
                width="230"
                height="140"
                rx="20"
                fill="rgba(168, 85, 247, 0.08)"
                stroke="rgba(168, 85, 247, 0.3)"
                strokeDasharray="6 6"
              />
              <text x="740" y="362" fill="#d8b4fe" fontSize="13" fontWeight="700">
                {t.zoneButibori}
              </text>

              {nodes.map((n) => (
                <line
                  key={`line-${n.id}`}
                  x1={285}
                  y1={245}
                  x2={n.mapX}
                  y2={n.mapY}
                  stroke={
                    selectedNode?.id === n.id
                      ? 'rgba(251, 191, 36, 0.9)'
                      : 'rgba(148, 163, 184, 0.25)'
                  }
                  strokeWidth={selectedNode?.id === n.id ? 2.5 : 1.2}
                  strokeDasharray={n.zone === 'Hingna MIDC' ? undefined : '4 4'}
                />
              ))}

              <g transform="translate(285, 245)">
                <circle r="22" fill="rgba(239, 68, 68, 0.22)" className="animate-pulse" />
                <circle r="10" fill="#ef4444" stroke="#ffffff" strokeWidth="2.5" />
                <text
                  y="24"
                  textAnchor="middle"
                  fill="#fca5a5"
                  fontSize="11"
                  fontWeight="700"
                >
                  {t.yourFactory}
                </text>
              </g>

              {nodes.map((n) => {
                const isSelected = selectedNode?.id === n.id;
                const fill =
                  n.type === 'Factory Store'
                    ? '#10b981'
                    : n.type === 'Local Dealer'
                      ? '#38bdf8'
                      : '#f59e0b';
                const count = countByNode[n.id] || 0;

                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.mapX}, ${n.mapY})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.name} (${n.zone}) — ${count}`}
                    onClick={() => setSelectedNodeId(n.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedNodeId(n.id);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {isSelected && (
                      <circle r="18" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
                    )}
                    <circle r="11" fill={fill} stroke="#0f172a" strokeWidth="2.5" />
                    <text
                      y="4"
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize="10"
                      fontWeight="800"
                    >
                      {count}
                    </text>
                    <text
                      y="-16"
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="11"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {n.name.split(' ').slice(0, 2).join(' ')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Simple Node Info Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
          {selectedNode && (
            <div className="space-y-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {selectedNode.type === 'Factory Store' && <Building2 className="h-3.5 w-3.5" />}
                  {selectedNode.type === 'Repair Shop' && <Wrench className="h-3.5 w-3.5" />}
                  {translateNodeType(lang, selectedNode.type)} · {translateZone(lang, selectedNode.zone)}
                </span>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedNode.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{selectedNode.plot}</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.travelTime}</div>
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                    <Clock className="h-4 w-4" />
                    {selectedNode.etaMinutes} {t.mins}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedNode.distanceKm} {t.kmAway}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.replySpeed}</div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
                    ~{selectedNode.avgConfirmMins} {t.mins}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.replyRate(selectedNode.responseRatePct)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs space-y-1">
                <div className="font-bold text-slate-900 dark:text-slate-100">{selectedNode.contactPerson}</div>
                <div className="flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                  <Phone className="h-3.5 w-3.5" />
                  {selectedNode.phone}
                </div>
                {(selectedNode.branchCode || selectedNode.shiftHours) && (
                  <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {selectedNode.branchCode && (
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {selectedNode.branchCode}
                      </span>
                    )}
                    {selectedNode.shiftHours && <span>{selectedNode.shiftHours}</span>}
                    {typeof selectedNode.maxDailyOrders === 'number' && (
                      <span>{selectedNode.maxDailyOrders}/day cap</span>
                    )}
                  </div>
                )}
                {selectedNode.dispatchBay && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Bay: {selectedNode.dispatchBay}
                  </div>
                )}
                {selectedNode.gstin && (
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    GSTIN: {selectedNode.gstin}
                  </div>
                )}
                {typeof selectedNode.geoLat === 'number' &&
                  typeof selectedNode.geoLng === 'number' && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      GPS: {selectedNode.geoLat.toFixed(4)}, {selectedNode.geoLng.toFixed(4)}
                    </div>
                  )}
                {selectedNode.capabilities && selectedNode.capabilities.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1.5">
                    {selectedNode.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {t.partsHere(countByNode[selectedNode.id] || 0)}
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {listings
                    .filter((l) => l.nodeId === selectedNode.id)
                    .map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs border border-slate-100 dark:border-slate-800"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                          {l.partName}
                        </span>
                        <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                          {l.isQtyApproximate ? t.about : ''}
                          {l.quantity}{' '}
                          {lang === 'mr' && l.unit === 'pcs' ? 'नग' : l.unit}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Simple 3-Step Growth Story */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              {t.growthTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{t.growthSub}</p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 shrink-0">
            {t.phases.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePhase(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  activePhase === p.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.stepLabel(p.id)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 p-4">
          <div className="space-y-2">
            <span className="inline-block rounded-md bg-indigo-100 dark:bg-indigo-950/80 px-2.5 py-0.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
              {phase.timeframe}
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{phase.title}</h3>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{phase.footprint}</p>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.members}</div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {phase.nodesCount}
                </div>
              </div>
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.avgDelivery}</div>
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {phase.medianEta}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">
              {t.howItWorks}
            </div>
            <ul className="space-y-2">
              {phase.howItWorks.map((bullet, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-3 py-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                >
                  <ArrowRight className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
              <strong>{t.whyItGrows}</strong> {phase.unlocksNext}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
