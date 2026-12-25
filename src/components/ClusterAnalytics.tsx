import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import {
  Activity,
  BarChart3,
  Building2,
  Clock,
  IndianRupee,
  Layers,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  TRANSLATIONS,
  translateCategory,
  translateDataSourceBadge,
  translateNodeType,
  translateZone,
  type Language,
} from '../i18n/translations';
import type { ClusterAnalytics as ClusterAnalyticsData } from '../types/spare';

interface ClusterAnalyticsProps {
  lang: Language;
  analytics: ClusterAnalyticsData | null;
  loading: boolean;
  onRefresh: () => void;
}

function formatInrCompact(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export const ClusterAnalytics: React.FC<ClusterAnalyticsProps> = ({
  lang,
  analytics,
  loading,
  onRefresh,
}) => {
  const t = TRANSLATIONS[lang].analyticsPage;
  const [buyerLeads, setBuyerLeads] = useState<
    Array<{
      id: string;
      name: string;
      phone: string;
      factoryName: string;
      email: string;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    api
      .getBuyerLeads()
      .then((res) => setBuyerLeads(res.leads))
      .catch(() => {
        // Ignore if not admin or offline
      });
  }, []);

  if (loading && !analytics) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        <RefreshCw className="mx-auto h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
        {TRANSLATIONS[lang].sync.syncing}
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
        <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Analytics unavailable. Please retry.
        </p>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const maxZoneValue = Math.max(1, ...analytics.byZone.map((z) => z.valueInr));
  const maxCatValue = Math.max(1, ...analytics.byCategory.map((c) => c.valueInr));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            {t.heading}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {t.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t.kpiBranches}</span>
            <Building2 className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {analytics.totals.nodes}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.byZone.length} belts
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t.kpiSkus}</span>
            <Package className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {analytics.totals.inStockSkus}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.totals.totalUnits} {t.kpiUnits}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t.kpiValue}</span>
            <IndianRupee className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {formatInrCompact(analytics.totals.inventoryValueInr)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.totals.outOfStockSkus} out of stock
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t.kpiCapacity}</span>
            <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {analytics.totals.totalDailyCapacity}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {t.kpiOrdersPerDay}
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
            <span>{t.kpiSaved}</span>
            <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-900 dark:text-emerald-200">
            {formatInrCompact(analytics.totals.downtimeSavedInr)}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
            {analytics.totals.activeDispatches} {t.kpiActiveOrders}
          </div>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Zone breakdown */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            {t.zoneTitle}
          </h3>
          <div className="space-y-3">
            {analytics.byZone.map((z) => {
              const pct = Math.max(6, Math.round((z.valueInr / maxZoneValue) * 100));
              return (
                <div key={z.zone} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {translateZone(lang, z.zone)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatInrCompact(z.valueInr)} · ~{Math.round(z.avgEtaMins)}m
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {z.nodes} branches · {z.skus} SKUs · {z.units} units
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category breakdown */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Package className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            {t.categoryTitle}
          </h3>
          <div className="space-y-2.5">
            {analytics.byCategory.map((c) => {
              const pct = Math.max(6, Math.round((c.valueInr / maxCatValue) * 100));
              return (
                <div key={c.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                      {translateCategory(lang, c.category)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      {c.skus} SKUs · {formatInrCompact(c.valueInr)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Data reliability mix */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {t.sourceTitle}
          </h3>
          <div className="space-y-2.5">
            {analytics.bySource.map((s) => {
              const badge = translateDataSourceBadge(lang, s.source);
              return (
                <div
                  key={s.source}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                    >
                      {badge.text}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {s.pct}% ({s.skus})
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.max(4, s.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Per-branch directory table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-5 py-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.branchesTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.branchesSub}</p>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 text-xs uppercase border-b border-slate-200 dark:border-slate-700/80">
              <tr>
                <th className="px-4 py-2.5">{t.cols.branch}</th>
                <th className="px-4 py-2.5">{t.cols.zone}</th>
                <th className="px-4 py-2.5">{t.cols.shift}</th>
                <th className="px-4 py-2.5">{t.cols.skus}</th>
                <th className="px-4 py-2.5">{t.cols.value}</th>
                <th className="px-4 py-2.5">{t.cols.response}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.topNodes.map((n) => (
                <tr key={n.nodeId} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {n.name}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-semibold text-slate-700 dark:text-slate-300">
                        {n.branchCode}
                      </span>
                      <span>{translateNodeType(lang, n.type)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {translateZone(lang, n.zone)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                    {n.shiftHours}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                    {n.skus} / {n.units}
                  </td>
                  <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatInrCompact(n.valueInr)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      {n.responseRatePct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Guest Buyers & Checkout Leads */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Guest Buyers &amp; Checkout Leads ({buyerLeads.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Details entered by name-only buyers during Cart checkout.
            </p>
          </div>
        </div>
        {buyerLeads.length === 0 ? (
          <p className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            No guest buyer checkouts recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700/80">
                <tr>
                  <th className="px-4 py-2.5">Buyer Name</th>
                  <th className="px-4 py-2.5">Factory Name</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {buyerLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                      {lead.name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      {lead.factoryName || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      {lead.phone || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                      {lead.email || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                      {new Date(lead.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
