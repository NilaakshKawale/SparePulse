import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crosshair,
  MapPin,
  PhoneCall,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  TRANSLATIONS,
  translateCondition,
  translateDataSourceBadge,
  translateMatchDetail,
  translateMatchReason,
  translateNodeType,
  translateZone,
  type Language,
} from '../i18n/translations';
import type {
  IndustrialNode,
  IndustrialZone,
  MatchResult,
  NodeType,
  SparePartListing,
} from '../types/spare';
import { matchSpareParts } from '../utils/fuzzyMatch';
import valveImg from '../assets/parts/valve.jpg';
import sensorImg from '../assets/parts/sensor.jpg';
import beltImg from '../assets/parts/belt.jpg';
import electricalImg from '../assets/parts/electrical.jpg';
import {
  CLUSTER_ORIGINS,
  estimateEtaMinutes,
  haversineKm,
} from '../utils/geo';

interface EmergencyFinderProps {
  lang: Language;
  listings: SparePartListing[];
  nodes: IndustrialNode[];
  onPingListing: (result: MatchResult) => void;
  onStartDispatch: (result: MatchResult) => void;
  pingedListingIds: Set<string>;
}

function PartCategoryThumbnail({
  category,
  customImageUrl,
  onUploadImage,
  onResetImage,
}: {
  category: string;
  customImageUrl?: string;
  onUploadImage: (dataUrl: string) => void;
  onResetImage: () => void;
}) {
  const c = category.toLowerCase();
  const aiImage = c.includes('valve') || c.includes('pneumatic')
    ? valveImg
    : c.includes('sensor')
      ? sensorImg
      : c.includes('belt') || c.includes('pulley')
        ? beltImg
        : c.includes('electrical') || c.includes('switchgear')
          ? electricalImg
          : null;

  const displayImage = customImageUrl || aiImage;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  let bg = 'from-indigo-500/15 to-purple-500/15 border-indigo-200 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400';
  let label = 'PART';
  let icon = (
    <svg viewBox="0 0 64 64" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.5">
      <circle cx="32" cy="32" r="20" />
      <circle cx="32" cy="32" r="8" />
      <path d="M32 12v6M32 46v6M12 32h6M46 32h6" />
    </svg>
  );

  if (c.includes('bearing')) {
    bg = 'from-sky-500/15 to-indigo-500/15 border-sky-200 dark:border-sky-800/60 text-sky-600 dark:text-sky-400';
    label = 'BEARING';
    icon = (
      <svg viewBox="0 0 64 64" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.5">
        <circle cx="32" cy="32" r="22" />
        <circle cx="32" cy="32" r="10" />
        <circle cx="32" cy="16" r="2.5" fill="currentColor" />
        <circle cx="32" cy="48" r="2.5" fill="currentColor" />
        <circle cx="16" cy="32" r="2.5" fill="currentColor" />
        <circle cx="48" cy="32" r="2.5" fill="currentColor" />
      </svg>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      {displayImage ? (
        <img
          src={displayImage}
          alt={category}
          className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shadow-xs"
        />
      ) : (
        <div
          className={`flex flex-col items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-xl border bg-gradient-to-br ${bg} select-none`}
          aria-hidden="true"
        >
          {icon}
          <span className="mt-1 text-[9px] font-bold tracking-wider uppercase opacity-80">{label}</span>
        </div>
      )}
      <div className="flex items-center gap-1.5 text-[10px]">
        <label className="cursor-pointer font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
          {customImageUrl ? 'Change' : 'Upload'}
          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
        </label>
        {customImageUrl && (
          <>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <button
              type="button"
              onClick={onResetImage}
              className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              AI
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export const EmergencyFinder: React.FC<EmergencyFinderProps> = ({
  lang,
  listings,
  nodes,
  onPingListing,
  onStartDispatch,
  pingedListingIds,
}) => {
  const [customImages, setCustomImages] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('sparepulse_custom_part_images');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleUploadPartImage = (listingId: string, dataUrl: string) => {
    setCustomImages((prev) => {
      const next = { ...prev, [listingId]: dataUrl };
      try {
        localStorage.setItem('sparepulse_custom_part_images', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const handleResetPartImage = (listingId: string) => {
    setCustomImages((prev) => {
      const next = { ...prev };
      delete next[listingId];
      try {
        localStorage.setItem('sparepulse_custom_part_images', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const t = TRANSLATIONS[lang].finder;
  const ta = TRANSLATIONS[lang].analyticsPage;
  const [query, setQuery] = useState('6205 bearing');
  const [urgentMode, setUrgentMode] = useState(true);
  const [zoneFilter, setZoneFilter] = useState<'All' | IndustrialZone>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | NodeType>('All');
  const [maxEta, setMaxEta] = useState<number>(60);
  const [originId, setOriginId] = useState<string>(CLUSTER_ORIGINS[0].id);
  const [customGps, setCustomGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);

  const activeOrigin = useMemo(() => {
    if (originId === 'gps' && customGps) return customGps;
    return CLUSTER_ORIGINS.find((o) => o.id === originId) || CLUSTER_ORIGINS[0];
  }, [originId, customGps]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsNote(ta.gpsUnavailable);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomGps({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setOriginId('gps');
        setGpsNote(null);
      },
      () => {
        setGpsNote(ta.gpsUnavailable);
      },
      { timeout: 6000 }
    );
  };

  const nodesById = useMemo(() => {
    const map: Record<string, IndustrialNode> = {};
    for (const n of nodes) {
      if (
        typeof n.geoLat === 'number' &&
        typeof n.geoLng === 'number' &&
        (originId !== CLUSTER_ORIGINS[0].id || customGps)
      ) {
        const km = haversineKm(activeOrigin.lat, activeOrigin.lng, n.geoLat, n.geoLng);
        map[n.id] = {
          ...n,
          distanceKm: km,
          etaMinutes: estimateEtaMinutes(km),
        };
      } else {
        map[n.id] = n;
      }
    }
    return map;
  }, [nodes, originId, customGps, activeOrigin]);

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
            ? 'border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 ring-1 ring-red-100 dark:ring-red-950'
            : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {t.heading}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => setUrgentMode((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              urgentMode
                ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                urgentMode ? 'bg-red-600 animate-pulse' : 'bg-slate-400'
              }`}
            />
            {urgentMode ? t.urgentOn : t.urgentOff}
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.placeholder}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70 py-3.5 pl-12 pr-24 text-base font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-950"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg bg-slate-200 dark:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 cursor-pointer"
            >
              {t.clear}
            </button>
          )}
        </div>

        {/* Simple Examples */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            {t.trySearching}
          </span>
          {t.examples.map((ex) => {
            const active = query.toLowerCase() === ex.query.toLowerCase();
            return (
              <button
                key={ex.query}
                type="button"
                onClick={() => setQuery(ex.query)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{ex.label}</span>
                <span
                  className={`text-[11px] font-normal ${
                    active ? 'text-indigo-100' : 'text-slate-400'
                  }`}
                >
                  · {ex.note}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simple Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t.areaLabel}</label>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as 'All' | IndustrialZone)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="All">{t.allAreas}</option>
              <option value="Hingna MIDC">{translateZone(lang, 'Hingna MIDC')}</option>
              <option value="MIHAN SEZ">{translateZone(lang, 'MIHAN SEZ')}</option>
              <option value="Butibori MIDC">{translateZone(lang, 'Butibori MIDC')}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t.fromLabel}</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | NodeType)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="All">{t.fromAll}</option>
              <option value="Factory Store">{t.fromFactory}</option>
              <option value="Local Dealer">{t.fromDealer}</option>
              <option value="Repair Shop">{t.fromRepair}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t.howFastLabel}</label>
            <select
              value={maxEta}
              onChange={(e) => setMaxEta(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value={20}>{t.under20}</option>
              <option value={35}>{t.under35}</option>
              <option value={60}>{t.under60}</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">{ta.originLabel}</label>
            <select
              value={originId}
              onChange={(e) => {
                setOriginId(e.target.value);
                setGpsNote(null);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              {CLUSTER_ORIGINS.map((o) => (
                <option key={o.id} value={o.id}>
                  {lang === 'mr' ? o.labelMr : o.labelEn}
                </option>
              ))}
              {customGps && (
                <option value="gps">
                  {ta.gpsActive} ({customGps.lat}, {customGps.lng})
                </option>
              )}
            </select>
            <button
              type="button"
              onClick={handleUseGps}
              title={ta.useMyLocation}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ta.useMyLocation}</span>
            </button>
          </div>
        </div>

        <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
          {gpsNote ? (
            <span className="text-amber-700 dark:text-amber-400">{gpsNote}</span>
          ) : (
            <>
              {t.foundPrefix} <strong className="text-slate-900 dark:text-slate-100">{matches.length}</strong>{' '}
              {matches.length === 1 ? t.foundSuffixSingular : t.foundSuffixPlural}
            </>
          )}
        </div>
      </div>

      {/* Results List */}
      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-10 text-center">
          <AlertCircle className="mx-auto h-9 w-9 text-amber-500 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{t.emptyTitle(maxEta)}</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">{t.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(
            matches.reduce<Record<string, typeof matches>>((acc, m) => {
              const cat = m.listing.category || 'Other';
              if (!acc[cat]) acc[cat] = [];
              acc[cat].push(m);
              return acc;
            }, {})
          ).map(([category, categoryMatches]) => (
            <div key={category} className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {category}
                </h3>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {categoryMatches.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {categoryMatches.map((m) => {
                  const src = translateDataSourceBadge(lang, m.listing.dataSource);
                  const isPinged = pingedListingIds.has(m.listing.id);
                  const reasonBadges = query.trim()
                    ? m.matchDetails && m.matchDetails.length > 0
                      ? m.matchDetails.slice(0, 2).map((d) => translateMatchDetail(lang, d))
                      : m.matchReasons.slice(0, 1).map((r) => translateMatchReason(lang, r))
                    : [];

                  return (
                    <div
                      key={m.listing.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-600 hover:shadow-md transition"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Compact Part Thumbnail + Clear Part Info */}
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <PartCategoryThumbnail
                      category={m.listing.category}
                      customImageUrl={customImages[m.listing.id]}
                      onUploadImage={(dataUrl) => handleUploadPartImage(m.listing.id, dataUrl)}
                      onResetImage={() => handleResetPartImage(m.listing.id)}
                    />
                    <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${src.badgeClass}`}
                      >
                        {src.text}
                      </span>
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {translateNodeType(lang, m.node.type)} · {translateZone(lang, m.node.zone)}
                      </span>
                      {reasonBadges.map((reasonText, idx) => (
                        <span
                          key={`${m.listing.id}-reason-${idx}`}
                          className="rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300"
                        >
                          ✓ {reasonText}
                        </span>
                      ))}
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {m.listing.partName}
                      </h3>
                      {m.listing.rawLabel !== m.listing.partName && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {t.writtenAs} &ldquo;{m.listing.rawLabel}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                        <MapPin className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        {m.node.name}
                      </span>
                      {m.node.branchCode && (
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {m.node.branchCode}
                        </span>
                      )}
                      {m.node.shiftHours && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {m.node.shiftHours}
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">{m.node.plot}</span>
                      {m.listing.binLocation && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {t.shelf} {m.listing.binLocation}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Owner: <span className="font-semibold text-slate-800 dark:text-slate-200">{m.node.contactPerson}</span> ·{' '}
                      <span className="font-mono">{m.node.phone}</span>
                    </p>
                    </div>
                  </div>

                  {/* Right: Speed, Quantity & Simple Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 lg:min-w-[270px] border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 pt-3 lg:pt-0 lg:pl-6">
                    <div className="flex items-center lg:justify-end gap-5">
                      <div className="text-left lg:text-right">
                        <div className="inline-flex items-center gap-1.5 text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                          <Clock className="h-4 w-4" />
                          {m.node.etaMinutes} {t.minsAway}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {m.node.distanceKm} {t.kmFromYou}
                        </div>
                      </div>

                      <div className="h-9 w-px bg-slate-200 dark:bg-slate-700" />

                      <div className="text-left lg:text-right">
                        <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {m.listing.isQtyApproximate ? t.about : ''}
                          {m.listing.quantity}{' '}
                          {lang === 'mr' && m.listing.unit === 'pcs'
                            ? 'नग'
                            : m.listing.unit}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {translateCondition(lang, m.listing.condition)}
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
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 cursor-default'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isPinged ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            {t.askedStore}
                          </>
                        ) : (
                          <>
                            <PhoneCall className="h-4 w-4" />
                            {t.askIfAvailable}
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onStartDispatch(m)}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                      >
                        <Truck className="h-4 w-4" />
                        {t.pickUpOrder}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
