import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import type {
  DataSourceType,
  IndustrialNode,
  IndustrialZone,
  MatchResult,
  NodeType,
  SparePartListing,
} from '../types/spare';
import { matchSpareParts } from '../utils/fuzzyMatch';

interface EmergencyFinderProps {
  listings: SparePartListing[];
  nodes: IndustrialNode[];
  onPingListing: (result: MatchResult) => void;
  onStartDispatch: (result: MatchResult) => void;
  pingedListingIds: Set<string>;
}

const EXAMPLE_SEARCHES = [
  { label: '6205 bearing', note: 'Common bearing' },
  { label: '62O5 2rs', note: 'Even with typos' },
  { label: '2 inch ball valve', note: 'Matches 50mm too' },
  { label: 'omron sensor', note: 'Short name' },
  { label: 'B52 belt', note: 'V-belt' },
];

const SOURCE_LABELS: Record<
  DataSourceType,
  { text: string; badgeClass: string }
> = {
  live_verified: {
    text: 'Checked today',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  spreadsheet_import: {
    text: 'From Excel sheet (confirm stock)',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  whatsapp_note: {
    text: 'From WhatsApp note',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  paper_ocr: {
    text: 'From paper notebook (please confirm)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function friendlyReason(reason: string): string {
  if (reason.startsWith('Exact SKU')) return 'Exact part number match';
  if (reason.startsWith('Normalized SKU') || reason.startsWith('Extracted SKU') || reason.startsWith('Typo/OCR')) {
    return 'Matched even with spelling/format difference';
  }
  if (reason.startsWith('Dimension alias')) return 'Matches equivalent size (2 inch = 50mm)';
  if (reason.startsWith('Partial SKU')) return 'Partial part number match';
  return 'Matches description';
}

export const EmergencyFinder: React.FC<EmergencyFinderProps> = ({
  listings,
  nodes,
  onPingListing,
  onStartDispatch,
  pingedListingIds,
}) => {
  const [query, setQuery] = useState('6205 bearing');
  const [urgentMode, setUrgentMode] = useState(true);
  const [zoneFilter, setZoneFilter] = useState<'All' | IndustrialZone>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | NodeType>('All');
  const [maxEta, setMaxEta] = useState<number>(60);

  const nodesById = useMemo(() => {
    const map: Record<string, IndustrialNode> = {};
    for (const n of nodes) map[n.id] = n;
    return map;
  }, [nodes]);

  const matches = useMemo(() => {
    const raw = matchSpareParts(query, listings, nodesById);
    return raw.filter((m) => {
      if (zoneFilter !== 'All' && m.node.zone !== zoneFilter) return false;
      if (typeFilter !== 'All' && m.node.type !== typeFilter) return false;
      if (m.node.etaMinutes > maxEta) return false;
      return true;
    });
  }, [query, listings, nodesById, zoneFilter, typeFilter, maxEta]);

  return (
    <div className="space-y-5">
      {/* Simple, Friendly Search Card */}
      <div
        className={`rounded-2xl border p-5 sm:p-6 shadow-xs transition-colors ${
          urgentMode
            ? 'border-red-200 bg-white ring-1 ring-red-100'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              What spare part do you need?
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Type a part name, number, or size — spelling mistakes or rough notes are okay.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setUrgentMode((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              urgentMode
                ? 'bg-red-50 border-red-300 text-red-800 hover:bg-red-100'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                urgentMode ? 'bg-red-600 animate-pulse' : 'bg-slate-400'
              }`}
            />
            {urgentMode ? 'Machine Stopped: Urgent Mode ON' : 'Normal Search'}
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Example: 6205 bearing, 2 inch valve, omron sensor..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3.5 pl-12 pr-24 text-base font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-300 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Simple Examples */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Try searching:
          </span>
          {EXAMPLE_SEARCHES.map((ex) => {
            const active = query.toLowerCase() === ex.label.toLowerCase();
            return (
              <button
                key={ex.label}
                type="button"
                onClick={() => setQuery(ex.label)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{ex.label}</span>
                <span className={`text-[11px] font-normal ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                  · {ex.note}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simple Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Area:</label>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as 'All' | IndustrialZone)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              <option value="All">All Nearby Areas</option>
              <option value="Hingna MIDC">Hingna MIDC</option>
              <option value="MIHAN SEZ">MIHAN SEZ</option>
              <option value="Butibori MIDC">Butibori MIDC</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">From:</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | NodeType)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              <option value="All">Anywhere (Factories & Shops)</option>
              <option value="Factory Store">Nearby Factories</option>
              <option value="Local Dealer">Local Dealers</option>
              <option value="Repair Shop">Repair Shops</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">How fast:</label>
            <select
              value={maxEta}
              onChange={(e) => setMaxEta(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              <option value={20}>Under 20 mins</option>
              <option value={35}>Under 35 mins</option>
              <option value={60}>Any distance (up to 1 hr)</option>
            </select>
          </div>
        </div>

        <div className="text-xs font-medium text-slate-600">
          Found <strong className="text-slate-900">{matches.length}</strong> nearby option
          {matches.length === 1 ? '' : 's'} (fastest shown first)
        </div>
      </div>

      {/* Results List */}
      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <AlertCircle className="mx-auto h-9 w-9 text-amber-500 mb-3" />
          <h3 className="text-base font-bold text-slate-900">
            No matching parts found within {maxEta} minutes
          </h3>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            Try choosing &ldquo;Any distance&rdquo; or &ldquo;All Nearby Areas&rdquo; above,
            or try typing a shorter name like &ldquo;bearing&rdquo; or &ldquo;valve&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {matches.map((m) => {
            const src = SOURCE_LABELS[m.listing.dataSource];
            const isPinged = pingedListingIds.has(m.listing.id);
            const primaryReason =
              query.trim() && m.matchReasons.length > 0
                ? friendlyReason(m.matchReasons[0])
                : null;

            return (
              <div
                key={m.listing.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-md transition"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Clear Part Info */}
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${src.badgeClass}`}
                      >
                        {src.text}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {m.node.type} · {m.node.zone}
                      </span>
                      {primaryReason && (
                        <span className="text-xs font-medium text-indigo-700">
                          ✓ {primaryReason}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {m.listing.partName}
                      </h3>
                      {m.listing.rawLabel !== m.listing.partName && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          Written in their register as: &ldquo;{m.listing.rawLabel}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        <MapPin className="h-4 w-4 text-indigo-600 shrink-0" />
                        {m.node.name}
                      </span>
                      <span className="text-xs text-slate-500">{m.node.plot}</span>
                      {m.listing.binLocation && (
                        <span className="text-xs text-slate-500">
                          Shelf: {m.listing.binLocation}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right: Speed, Quantity & Simple Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 lg:min-w-[270px] border-t lg:border-t-0 lg:border-l border-slate-100 pt-3 lg:pt-0 lg:pl-6">
                    <div className="flex items-center lg:justify-end gap-5">
                      <div className="text-left lg:text-right">
                        <div className="inline-flex items-center gap-1.5 text-base font-extrabold text-emerald-700">
                          <Clock className="h-4 w-4" />
                          {m.node.etaMinutes} mins away
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.node.distanceKm} km from you
                        </div>
                      </div>

                      <div className="h-9 w-px bg-slate-200" />

                      <div className="text-left lg:text-right">
                        <div className="text-base font-bold text-slate-900">
                          {m.listing.isQtyApproximate ? 'About ' : ''}
                          {m.listing.quantity} {m.listing.unit}
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.listing.condition}
                          {m.listing.priceInr ? ` · ₹${m.listing.priceInr}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 w-full sm:w-auto lg:w-full justify-end">
                      <button
                        type="button"
                        onClick={() => onPingListing(m)}
                        disabled={isPinged}
                        className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                          isPinged
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-default'
                            : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isPinged ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Asked Store
                          </>
                        ) : (
                          <>
                            <PhoneCall className="h-4 w-4" />
                            Ask if Available
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onStartDispatch(m)}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                      >
                        <Truck className="h-4 w-4" />
                        Pick Up / Order
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
