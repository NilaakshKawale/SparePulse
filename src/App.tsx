import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  IndianRupee,
  Languages,
  Map as MapIcon,
  PlusCircle,
  RotateCcw,
  Search,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { ClusterMapGrowth } from './components/ClusterMapGrowth';
import { DispatchAndInbox } from './components/DispatchAndInbox';
import { DispatchModal } from './components/DispatchModal';
import { EmergencyFinder } from './components/EmergencyFinder';
import { IngestionStudio } from './components/IngestionStudio';
import {
  SEED_DISPATCHES,
  SEED_LISTINGS,
  SEED_NODES,
  SEED_PINGS,
} from './data/seedData';
import { TRANSLATIONS, type Language } from './i18n/translations';
import type {
  DeliveryMode,
  DispatchOrder,
  DispatchStatus,
  IndustrialNode,
  MatchResult,
  SparePartListing,
  StockPing,
} from './types/spare';

type TabKey = 'finder' | 'ingest' | 'dispatch' | 'growth';

const STORAGE_KEY = 'sparepulse_state_v3';
const LANG_STORAGE_KEY = 'sparepulse_lang_v1';

interface PersistedState {
  nodes: IndustrialNode[];
  listings: SparePartListing[];
  pings: StockPing[];
  dispatches: DispatchOrder[];
}

function loadInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'mr' || saved === 'en') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        Array.isArray(parsed.nodes) &&
        Array.isArray(parsed.listings) &&
        Array.isArray(parsed.pings) &&
        Array.isArray(parsed.dispatches)
      ) {
        return {
          nodes: parsed.nodes,
          listings: parsed.listings,
          pings: parsed.pings,
          dispatches: parsed.dispatches,
        };
      }
    }
  } catch {
    // Fall back to seed data
  }
  return {
    nodes: SEED_NODES,
    listings: SEED_LISTINGS,
    pings: SEED_PINGS,
    dispatches: SEED_DISPATCHES,
  };
}

const DISPATCH_SEQUENCE: DispatchStatus[] = [
  'requested',
  'confirmed_on_shelf',
  'runner_dispatched',
  'delivered_line_restarted',
];

export function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [lang, setLang] = useState<Language>(() => loadInitialLang());
  const [activeTab, setActiveTab] = useState<TabKey>('finder');
  const [nodes, setNodes] = useState<IndustrialNode[]>(initial.nodes);
  const [focusedNodeId, setFocusedNodeId] = useState<string | undefined>(undefined);
  const [listings, setListings] = useState<SparePartListing[]>(initial.listings);
  const [pings, setPings] = useState<StockPing[]>(initial.pings);
  const [dispatches, setDispatches] = useState<DispatchOrder[]>(initial.dispatches);
  const [dispatchTarget, setDispatchTarget] = useState<MatchResult | null>(null);
  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      document.documentElement.lang = lang;
    } catch {
      // Ignore storage quota errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      const payload: PersistedState = { nodes, listings, pings, dispatches };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [nodes, listings, pings, dispatches]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pingedListingIds = useMemo(
    () => new Set(pings.map((p) => p.listingId)),
    [pings]
  );

  const pendingPingsCount = useMemo(
    () => pings.filter((p) => p.status === 'pending_reply').length,
    [pings]
  );

  const activeDispatchCount = useMemo(
    () => dispatches.filter((d) => d.status !== 'delivered_line_restarted').length,
    [dispatches]
  );

  const totalDowntimeSavedInr = useMemo(
    () =>
      dispatches.reduce(
        (sum, d) => sum + d.estimatedDowntimeCostPerHrInr * d.hoursSaved,
        0
      ),
    [dispatches]
  );

  const handlePingListing = (result: MatchResult) => {
    const newPing: StockPing = {
      id: `ping-${Date.now()}`,
      listingId: result.listing.id,
      partName: result.listing.partName,
      sku: result.listing.normalizedSku || result.listing.rawSku || 'TEXT-MATCH',
      nodeName: result.node.name,
      nodePhone: result.node.phone,
      requestedQty: 1,
      status: 'pending_reply',
      createdAt: lang === 'mr' ? 'आत्ताच' : 'Just now',
    };
    setPings((prev) => [newPing, ...prev]);
    setToast({
      title: t.toasts.pingSentTitle(result.node.name),
      subtitle: t.toasts.pingSentSub(result.node.contactPerson, result.node.avgConfirmMins),
    });
  };

  const handleConfirmDispatch = ({
    match,
    quantity,
    deliveryMode,
    downtimeCostPerHr,
  }: {
    match: MatchResult;
    quantity: number;
    deliveryMode: DeliveryMode;
    downtimeCostPerHr: number;
  }) => {
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const etaOffset =
      deliveryMode === 'Hyperlocal Porter Van'
        ? 6
        : deliveryMode === 'Dealer Express'
          ? 4
          : 0;
    const newOrder: DispatchOrder = {
      id: `DSP-${Math.floor(5000 + Math.random() * 4999)}`,
      listingId: match.listing.id,
      partName: match.listing.partName,
      sku: match.listing.normalizedSku || 'CUSTOM',
      fromNodeName: match.node.name,
      fromPlot: match.node.plot,
      distanceKm: match.node.distanceKm,
      etaMinutes: match.node.etaMinutes + etaOffset,
      quantity,
      deliveryMode,
      gatePassOtp: otp,
      status: 'confirmed_on_shelf',
      createdAt: lang === 'mr' ? 'आत्ताच' : 'Just now',
      estimatedDowntimeCostPerHrInr: downtimeCostPerHr,
      hoursSaved: 16,
    };

    setDispatches((prev) => [newOrder, ...prev]);
    setDispatchTarget(null);
    setActiveTab('dispatch');
    setToast({
      title: t.toasts.dispatchTitle(otp),
      subtitle: t.toasts.dispatchSub(newOrder.etaMinutes, match.node.name),
    });
  };

  const handleAdvanceDispatch = (id: string) => {
    setDispatches((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const idx = DISPATCH_SEQUENCE.indexOf(d.status);
        const nextStatus =
          idx >= 0 && idx < DISPATCH_SEQUENCE.length - 1
            ? DISPATCH_SEQUENCE[idx + 1]
            : d.status;
        return { ...d, status: nextStatus };
      })
    );
  };

  const handleRespondPing = (id: string, confirmed: boolean) => {
    const targetPing = pings.find((p) => p.id === id);
    setPings((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        return confirmed
          ? {
              ...p,
              status: 'confirmed_held',
              holdExpiresInMins: 45,
              replyNote:
                lang === 'mr'
                  ? 'शेल्फवर तपासले — ४५ मिनिटांसाठी काउंटरवर बाजूला ठेवले आहे.'
                  : 'Checked on shelf — keeping it aside at the counter for 45 mins.',
            }
          : {
              ...p,
              status: 'out_of_stock',
              replyNote:
                lang === 'mr'
                  ? 'माफ करा, आत्ताच संपले — स्टॉक नाही म्हणून नोंदवले.'
                  : 'Sorry, just finished — marked out of stock.',
            };
      })
    );

    if (targetPing) {
      setListings((prev) =>
        prev.map((l) => {
          if (l.id !== targetPing.listingId) return l;
          return confirmed
            ? {
                ...l,
                dataSource: 'live_verified',
                isQtyApproximate: false,
                lastUpdatedLabel: lang === 'mr' ? 'आत्ताच तपासलेले' : 'Checked just now',
                hoursSinceConfirmed: 0,
              }
            : {
                ...l,
                quantity: 0,
                lastUpdatedLabel: lang === 'mr' ? 'स्टॉक संपला' : 'Out of stock',
                hoursSinceConfirmed: 0,
              };
        })
      );
    }
  };

  const handlePublishListings = (
    newListings: SparePartListing[],
    newNode?: IndustrialNode
  ) => {
    if (newNode) {
      setNodes((prev) => [...prev, newNode]);
      setFocusedNodeId(newNode.id);
    }
    setListings((prev) => [...newListings, ...prev]);
    setToast({
      title: t.toasts.publishedTitle(newListings.length, newNode?.name),
      subtitle: t.toasts.publishedSub,
    });
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setNodes(SEED_NODES);
    setFocusedNodeId(undefined);
    setListings(SEED_LISTINGS);
    setPings(SEED_PINGS);
    setDispatches(SEED_DISPATCHES);
    setToast({
      title: t.toasts.resetTitle,
      subtitle: t.toasts.resetSub,
    });
  };

  const navItems: Array<{
    key: TabKey;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: 'finder',
      label: t.nav.finder,
      icon: <Search className="h-4 w-4" />,
    },
    {
      key: 'ingest',
      label: t.nav.ingest,
      icon: <PlusCircle className="h-4 w-4" />,
    },
    {
      key: 'dispatch',
      label: t.nav.dispatch,
      icon: <Truck className="h-4 w-4" />,
      badge: pendingPingsCount + activeDispatchCount,
    },
    {
      key: 'growth',
      label: t.nav.growth,
      icon: <MapIcon className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Simple, Clean Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  {t.appName}
                </h1>
                <p className="text-xs text-slate-500">{t.appTagline}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-700" />
                <span className="text-emerald-800">{t.downtimeSaved}</span>
                <strong className="text-emerald-900">
                  ₹{(totalDowntimeSavedInr / 100000).toFixed(2)}L
                </strong>
              </div>

              {/* Language Switcher: English / मराठी */}
              <div
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5"
                role="group"
                aria-label="Language selector"
              >
                <span className="px-2 text-slate-500 hidden sm:inline-flex items-center">
                  <Languages className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang('mr')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    lang === 'mr'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  मराठी
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetDemo}
                title={t.reset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.reset}
              </button>
            </div>
          </div>

          {/* Clear Tab Navigation */}
          <nav className="flex flex-wrap items-center gap-1.5 pb-3">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'bg-white text-indigo-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6">
        {activeTab === 'finder' && (
          <EmergencyFinder
            lang={lang}
            listings={listings.filter((l) => l.quantity > 0)}
            nodes={nodes}
            onPingListing={handlePingListing}
            onStartDispatch={(result) => setDispatchTarget(result)}
            pingedListingIds={pingedListingIds}
          />
        )}

        {activeTab === 'ingest' && (
          <IngestionStudio
            lang={lang}
            nodes={nodes}
            onPublishListings={handlePublishListings}
            onViewMap={(nodeId) => {
              if (nodeId) setFocusedNodeId(nodeId);
              setActiveTab('growth');
            }}
          />
        )}

        {activeTab === 'dispatch' && (
          <DispatchAndInbox
            lang={lang}
            dispatches={dispatches}
            pings={pings}
            onAdvanceDispatch={handleAdvanceDispatch}
            onRespondPing={handleRespondPing}
          />
        )}

        {activeTab === 'growth' && (
          <ClusterMapGrowth
            key={focusedNodeId || 'default-map'}
            lang={lang}
            nodes={nodes}
            listings={listings.filter((l) => l.quantity > 0)}
            focusedNodeId={focusedNodeId}
          />
        )}
      </main>

      {/* Pickup Modal */}
      <DispatchModal
        key={dispatchTarget?.listing.id || 'closed'}
        lang={lang}
        match={dispatchTarget}
        onClose={() => setDispatchTarget(null)}
        onConfirmDispatch={handleConfirmDispatch}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-xl">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold">{toast.title}</div>
              <div className="text-xs text-slate-600 mt-0.5">{toast.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
