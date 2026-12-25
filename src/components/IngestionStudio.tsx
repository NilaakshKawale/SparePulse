import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MapPin,
  MessageSquare,
  PlusCircle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SAMPLE_MESSY_INPUTS } from '../data/seedData';
import {
  TRANSLATIONS,
  translateCategory,
  translateNodeType,
  translateZone,
  type Language,
} from '../i18n/translations';
import type {
  AuthUser,
  DataSourceType,
  IndustrialNode,
  IndustrialZone,
  NodeType,
  ParsedIngestionItem,
  SparePartListing,
} from '../types/spare';
import { parseMessyInventory } from '../utils/messyParser';
import idleStockBg from '../assets/idle-stock-bg.jpg';
import valveImg from '../assets/parts/valve.jpg';
import sensorImg from '../assets/parts/sensor.jpg';
import beltImg from '../assets/parts/belt.jpg';
import electricalImg from '../assets/parts/electrical.jpg';

function IngestionPartThumbnail({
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
  const aiImage =
    c.includes('valve') || c.includes('pneumatic')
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

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      {displayImage ? (
        <img
          src={displayImage}
          alt={category}
          className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-white shadow-xs"
        />
      ) : (
        <div className="flex flex-col items-center justify-center w-12 h-12 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-gradient-to-br from-sky-500/15 to-indigo-500/15 text-sky-600 dark:text-sky-400 select-none">
          <svg viewBox="0 0 64 64" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="32" cy="32" r="22" />
            <circle cx="32" cy="32" r="10" />
            <circle cx="32" cy="16" r="2.5" fill="currentColor" />
            <circle cx="32" cy="48" r="2.5" fill="currentColor" />
          </svg>
        </div>
      )}
      <div className="flex items-center gap-1 text-[10px]">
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

interface IngestionStudioProps {
  lang: Language;
  currentUser: AuthUser;
  nodes: IndustrialNode[];
  listings: SparePartListing[];
  onTogglePartVisibility: (listing: SparePartListing) => void;
  onPublishListings: (newListings: SparePartListing[], newNode?: IndustrialNode) => void;
  onViewMap: (nodeId?: string) => void;
}

const ZONE_DEFAULTS: Record<IndustrialZone, { distanceKm: number; etaMinutes: number }> = {
  'Hingna MIDC': { distanceKm: 2.4, etaMinutes: 16 },
  'MIHAN SEZ': { distanceKm: 9.0, etaMinutes: 30 },
  'Butibori MIDC': { distanceKm: 19.0, etaMinutes: 45 },
};

const ZONE_BOUNDS: Record<
  IndustrialZone,
  { minX: number; maxX: number; minY: number; maxY: number }
> = {
  'Hingna MIDC': { minX: 110, maxX: 445, minY: 145, maxY: 345 },
  'MIHAN SEZ': { minX: 585, maxX: 790, minY: 145, maxY: 280 },
  'Butibori MIDC': { minX: 755, maxX: 915, minY: 385, maxY: 450 },
};

function pickMapPosition(
  zone: IndustrialZone,
  existingNodes: IndustrialNode[]
): { mapX: number; mapY: number } {
  const b = ZONE_BOUNDS[zone];
  const obstacles = [
    ...existingNodes.map((n) => ({ x: n.mapX, y: n.mapY })),
    { x: 285, y: 245 }, // Buyer plant marker
  ];

  let best = { mapX: Math.round((b.minX + b.maxX) / 2), mapY: Math.round((b.minY + b.maxY) / 2) };
  let bestMinDist = -1;

  for (let x = b.minX; x <= b.maxX; x += 35) {
    for (let y = b.minY; y <= b.maxY; y += 35) {
      let minDist = Infinity;
      for (const o of obstacles) {
        const d = Math.hypot(x - o.x, y - o.y);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = { mapX: x, mapY: y };
      }
    }
  }

  return best;
}

export const IngestionStudio: React.FC<IngestionStudioProps> = ({
  lang,
  currentUser,
  nodes,
  listings,
  onTogglePartVisibility,
  onPublishListings,
  onViewMap,
}) => {
  const t = TRANSLATIONS[lang].ingest;
  const isAdmin = currentUser.role === 'admin';
  const [rawText, setRawText] = useState<string>(SAMPLE_MESSY_INPUTS.whatsappRegister);
  const [sourceType, setSourceType] = useState<DataSourceType>('whatsapp_note');

  // Admins can create new stores; tenant members publish to their own store
  const [storeMode, setStoreMode] = useState<'new' | 'existing'>(
    isAdmin ? 'new' : 'existing'
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    (!isAdmin && currentUser.tenantId) || nodes[0]?.id || ''
  );

  // New factory/shop form state
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreType, setNewStoreType] = useState<NodeType>('Factory Store');
  const [newStoreZone, setNewStoreZone] = useState<IndustrialZone>('Hingna MIDC');
  const [newStorePlot, setNewStorePlot] = useState('');
  const [newStoreContact, setNewStoreContact] = useState('');
  const [newStorePhone, setNewStorePhone] = useState('');
  const [newStoreDistance, setNewStoreDistance] = useState<number>(2.4);

  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [publishedInfo, setPublishedInfo] = useState<{
    count: number;
    nodeId: string;
  } | null>(null);

  const parsedItems = useMemo(() => parseMessyInventory(rawText), [rawText]);
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const [customImages, setCustomImages] = useState<Record<string, string>>({});

  const orderedItems = useMemo(() => {
    if (customOrder.length === 0) return parsedItems;
    const indexMap = new Map(customOrder.map((id, idx) => [id, idx]));
    return [...parsedItems].sort((a, b) => {
      const ia = indexMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const ib = indexMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [parsedItems, customOrder]);

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedItems.length) return;
    const ids = orderedItems.map((item) => item.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setCustomOrder(ids);
  };

  const activeItems = useMemo(
    () => orderedItems.filter((item) => !excludedIds.has(item.id)),
    [orderedItems, excludedIds]
  );

  const handleZoneChange = (zone: IndustrialZone) => {
    setNewStoreZone(zone);
    setNewStoreDistance(ZONE_DEFAULTS[zone].distanceKm);
  };

  const handleFillSampleStore = () => {
    setStoreMode('new');
    setNewStoreName(
      lang === 'mr' ? 'भारत ऑटो गिअर्स प्रा. लि.' : 'Bharat Auto Gears Pvt Ltd'
    );
    setNewStoreType('Factory Store');
    setNewStoreZone('Hingna MIDC');
    setNewStorePlot(lang === 'mr' ? 'प्लॉट K-12, हिंगणा MIDC' : 'Plot K-12, Hingna MIDC');
    setNewStoreContact(lang === 'mr' ? 'राजेश पाटील' : 'Rajesh Patil');
    setNewStorePhone('+91 98231 55410');
    setNewStoreDistance(2.2);
  };

  const handleLoadSample = (sampleText: string, src: DataSourceType) => {
    setRawText(sampleText);
    setSourceType(src);
    setExcludedIds(new Set());
    setPublishedInfo(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setRawText(text);
      setSourceType('spreadsheet_import');
      setExcludedIds(new Set());
      setPublishedInfo(null);
    };
    reader.readAsText(file);
  };

  const toggleItem = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const canPublish =
    activeItems.length > 0 &&
    (storeMode === 'existing' ? Boolean(selectedNodeId) : newStoreName.trim().length > 0);

  const handlePublish = () => {
    if (!canPublish) return;
    const now = Date.now();

    let targetNodeId = selectedNodeId;
    let createdNode: IndustrialNode | undefined;

    if (storeMode === 'new') {
      const pos = pickMapPosition(newStoreZone, nodes);
      const dist = Math.max(0.5, Number(newStoreDistance) || ZONE_DEFAULTS[newStoreZone].distanceKm);
      const eta = Math.max(8, Math.round(dist * 2.2 + 8));
      targetNodeId = `node-custom-${now}`;
      createdNode = {
        id: targetNodeId,
        name: newStoreName.trim(),
        type: newStoreType,
        zone: newStoreZone,
        plot: newStorePlot.trim() || `${newStoreZone}`,
        distanceKm: Number(dist.toFixed(1)),
        etaMinutes: eta,
        phone: newStorePhone.trim() || '+91 98230 00000',
        contactPerson: newStoreContact.trim() || 'Store Manager',
        responseRatePct: 95,
        avgConfirmMins: 5,
        mapX: pos.mapX,
        mapY: pos.mapY,
        verifiedSince: 'Newly Joined',
      };
    }

    const newListings: SparePartListing[] = activeItems.map((item, i) => ({
      id: `ingested-${now}-${i}`,
      nodeId: targetNodeId,
      rawLabel: item.rawLine,
      partName: item.partName,
      normalizedSku: item.normalizedSku || `CUST-${now % 1000}-${i}`,
      rawSku: item.rawSku || undefined,
      category: item.category,
      quantity: item.quantity,
      isQtyApproximate: item.isQtyApproximate,
      unit: 'pcs',
      condition: item.condition,
      binLocation: item.binLocation,
      dataSource: sourceType,
      lastUpdatedLabel: 'Just added',
      hoursSinceConfirmed: 0.1,
    }));

    onPublishListings(newListings, createdNode);
    setPublishedInfo({ count: newListings.length, nodeId: targetNodeId });

    if (createdNode) {
      setSelectedNodeId(createdNode.id);
      setNewStoreName('');
      setNewStorePlot('');
      setNewStoreContact('');
      setNewStorePhone('');
    }
  };

  return (
    <div className="relative z-0 space-y-5">
      {/* Fixed blurred background overlay */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
        <img
          src={idleStockBg}
          alt=""
          className="h-full w-full object-cover scale-105 blur-[2px]"
        />
        <div className="absolute inset-0 bg-purple-100/55 dark:bg-purple-950/65" />
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.heading}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setStoreMode('new')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                  storeMode === 'new'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Building2 className="h-4 w-4" />
                {t.modeNew}
              </button>
            )}

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {t.uploadBtn}
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Step 1 & 2: New Factory/Shop (Default) OR Existing Factory/Shop */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t.step1}</span>
            {isAdmin ? (
              <div className="inline-flex rounded-lg bg-slate-200/80 dark:bg-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setStoreMode('new')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    storeMode === 'new'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.modeNew}
                </button>
                <button
                  type="button"
                  onClick={() => setStoreMode('existing')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    storeMode === 'existing'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.modeExisting}
                </button>
              </div>
            ) : (
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {currentUser.privacyMode ? 'XXXXXX' : (currentUser.tenantName || selectedNodeId)}
              </span>
            )}
          </div>

          {storeMode === 'new' ? (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {t.newStoreTitle}
                </span>
                <button
                  type="button"
                  onClick={handleFillSampleStore}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  {t.fillSampleStore}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.storeNameLabel}
                  </label>
                  <input
                    type="text"
                    value={newStoreName}
                    onChange={(e) => setNewStoreName(e.target.value)}
                    placeholder={t.storeNamePlaceholder}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.storeTypeLabel}
                  </label>
                  <select
                    value={newStoreType}
                    onChange={(e) => setNewStoreType(e.target.value as NodeType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
                  >
                    <option value="Factory Store">{translateNodeType(lang, 'Factory Store')}</option>
                    <option value="Local Dealer">{translateNodeType(lang, 'Local Dealer')}</option>
                    <option value="Repair Shop">{translateNodeType(lang, 'Repair Shop')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.storeAreaLabel}
                  </label>
                  <select
                    value={newStoreZone}
                    onChange={(e) => handleZoneChange(e.target.value as IndustrialZone)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
                  >
                    <option value="Hingna MIDC">{translateZone(lang, 'Hingna MIDC')}</option>
                    <option value="MIHAN SEZ">{translateZone(lang, 'MIHAN SEZ')}</option>
                    <option value="Butibori MIDC">{translateZone(lang, 'Butibori MIDC')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.storePlotLabel}
                  </label>
                  <input
                    type="text"
                    value={newStorePlot}
                    onChange={(e) => setNewStorePlot(e.target.value)}
                    placeholder={t.storePlotPlaceholder}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.storeContactLabel}
                  </label>
                  <input
                    type="text"
                    value={newStoreContact}
                    onChange={(e) => setNewStoreContact(e.target.value)}
                    placeholder={t.storeContactPlaceholder}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t.storePhoneLabel}
                    </label>
                    <input
                      type="text"
                      value={newStorePhone}
                      onChange={(e) => setNewStorePhone(e.target.value)}
                      placeholder={t.storePhonePlaceholder}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t.storeDistanceLabel}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="40"
                      value={newStoreDistance}
                      onChange={(e) => setNewStoreDistance(Number(e.target.value) || 1)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <select
                value={selectedNodeId}
                disabled={!isAdmin}
                onChange={(e) => setSelectedNodeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400"
              >
                {(isAdmin ? nodes : nodes.filter((n) => n.id === currentUser.tenantId)).map(
                  (n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({translateZone(lang, n.zone)})
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {t.step2}
            </label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as DataSourceType)}
              className="w-full sm:w-1/2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="whatsapp_note">{t.sourceOptions.whatsapp_note}</option>
              <option value="spreadsheet_import">{t.sourceOptions.spreadsheet_import}</option>
              <option value="paper_ocr">{t.sourceOptions.paper_ocr}</option>
              <option value="live_verified">{t.sourceOptions.live_verified}</option>
            </select>
          </div>
        </div>

        {/* Sample Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.tryExample}</span>
          <button
            type="button"
            onClick={() =>
              handleLoadSample(SAMPLE_MESSY_INPUTS.whatsappRegister, 'whatsapp_note')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/50 px-3 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {t.sampleWhatsapp}
          </button>
          <button
            type="button"
            onClick={() =>
              handleLoadSample(SAMPLE_MESSY_INPUTS.excelCsv, 'spreadsheet_import')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {t.sampleExcel}
          </button>
          <button
            type="button"
            onClick={() => handleLoadSample(SAMPLE_MESSY_INPUTS.paperOcr, 'paper_ocr')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            {t.samplePaper}
          </button>
        </div>

        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setPublishedInfo(null);
          }}
          placeholder={t.textareaPlaceholder}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70 p-3.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              {t.foundCount(activeItems.length)}
            </span>
            {storeMode === 'new' && !newStoreName.trim() && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400 block">
                {t.nameRequiredHint}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handlePublish}
            disabled={!canPublish}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            {t.addBtn(activeItems.length)}
          </button>
        </div>

        {publishedInfo && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{t.addedBanner(publishedInfo.count)}</span>
            </div>
            <button
              type="button"
              onClick={() => onViewMap(publishedInfo.nodeId)}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              {t.viewOnMapBtn}
            </button>
          </div>
        )}
      </div>

      {/* Simple Preview Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.step3Title(parsedItems.length)}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">{t.step3Hint}</span>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 text-xs uppercase border-b border-slate-200 dark:border-slate-700/80">
              <tr>
                <th className="px-4 py-2.5">{t.cols.share}</th>
                <th className="px-3 py-2.5">Order</th>
                <th className="px-3 py-2.5">Photo</th>
                <th className="px-4 py-2.5">{t.cols.partName}</th>
                <th className="px-4 py-2.5">{t.cols.partCode}</th>
                <th className="px-4 py-2.5">{t.cols.typeShelf}</th>
                <th className="px-4 py-2.5">{t.cols.qty}</th>
                <th className="px-4 py-2.5">{t.cols.note}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orderedItems.map((item: ParsedIngestionItem, idx: number) => {
                const included = !excludedIds.has(item.id);
                return (
                  <tr
                    key={item.id}
                    className={included ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-800/70 opacity-50'}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={included}
                        onChange={() => toggleItem(item.id)}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          title="Move up"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === orderedItems.length - 1}
                          title="Move down"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <IngestionPartThumbnail
                        category={item.category}
                        customImageUrl={customImages[item.id]}
                        onUploadImage={(dataUrl) =>
                          setCustomImages((prev) => ({ ...prev, [item.id]: dataUrl }))
                        }
                        onResetImage={() =>
                          setCustomImages((prev) => {
                            const next = { ...prev };
                            delete next[item.id];
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{item.partName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {t.originalPrefix} {item.rawLine}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.normalizedSku ? (
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {item.normalizedSku}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">{t.byNameOnly}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {translateCategory(lang, item.category)}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{item.binLocation}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                      {item.isQtyApproximate ? t.about : ''}
                      {item.quantity} {t.pcs}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.isQtyApproximate || item.condition === 'Unverified' ? (
                        <span className="rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-amber-800 dark:text-amber-300 font-medium">
                          {t.buyerConfirm}
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-emerald-800 dark:text-emerald-300 font-medium">
                          {t.readyToShare}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Privacy: Show / Hide Spare Parts */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Inventory Privacy (Show / Hide Parts)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hidden parts will not appear on the main Find a Part search dashboard.
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
          {listings
            .filter((item) => isAdmin || item.nodeId === currentUser.tenantId)
            .map((item) => (
              <div
                key={item.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.partName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    SKU: {item.normalizedSku} · Qty: {item.quantity} {item.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePartVisibility(item)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    item.isHidden
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/80'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/80'
                  }`}
                >
                  {item.isHidden ? 'Hidden (Click to Show)' : 'Public (Click to Hide)'}
                </button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
