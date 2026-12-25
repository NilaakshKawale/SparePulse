import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  IndianRupee,
  Info,
  Languages,
  LogOut,
  Map as MapIcon,
  Moon,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Truck,
  UserCircle2,
  Wifi,
  WifiOff,
  Wrench,
  X,
  Eye,
  EyeOff,
  ShoppingCart,
} from 'lucide-react';
import { api, ApiError } from './api/client';
import { AuthGate } from './components/AuthGate';
import { ClusterAnalytics } from './components/ClusterAnalytics';
import { ClusterMapGrowth } from './components/ClusterMapGrowth';
import { DispatchAndInbox } from './components/DispatchAndInbox';
import { DispatchModal } from './components/DispatchModal';
import { EmergencyFinder } from './components/EmergencyFinder';
import { IngestionStudio } from './components/IngestionStudio';
import { TRANSLATIONS, type Language } from './i18n/translations';
import type {
  ApiStateSnapshot,
  AuthUser,
  ClusterAnalytics as ClusterAnalyticsData,
  DeliveryMode,
  DispatchOrder,
  IndustrialNode,
  MatchResult,
  SparePartListing,
  StockPing,
} from './types/spare';

type TabKey = 'finder' | 'ingest' | 'dispatch' | 'growth' | 'analytics';
type SyncStatus = 'connecting' | 'live' | 'offline';
type ThemeMode = 'light' | 'dark';

const LANG_STORAGE_KEY = 'sparepulse_lang_v1';
const THEME_STORAGE_KEY = 'sparepulse_theme_v1';

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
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

export function App() {
  const [lang, setLang] = useState<Language>(() => loadInitialLang());
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [loadingState, setLoadingState] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>('finder');

  // Sync tab navigation with browser history so mobile Back returns to main dashboard
  useEffect(() => {
    window.history.replaceState({ tab: 'finder' }, '');
    const handlePopState = (e: PopStateEvent) => {
      const nextTab = (e.state?.tab as TabKey) || 'finder';
      setActiveTab(nextTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectTab = (tab: TabKey) => {
    if (tab !== activeTab) {
      window.history.pushState({ tab }, '');
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const [nodes, setNodes] = useState<IndustrialNode[]>([]);
  const [focusedNodeId, setFocusedNodeId] = useState<string | undefined>(undefined);
  const [listings, setListings] = useState<SparePartListing[]>([]);
  const [pings, setPings] = useState<StockPing[]>([]);
  const [dispatches, setDispatches] = useState<DispatchOrder[]>([]);
  const [analytics, setAnalytics] = useState<ClusterAnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [chatRefreshSignal, setChatRefreshSignal] = useState(0);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [cart, setCart] = useState<
    Array<{ listing: SparePartListing; node: IndustrialNode; qty: number }>
  >([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerFactory, setBuyerFactory] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [accountMenuOpen]);
  const [dispatchTarget, setDispatchTarget] = useState<MatchResult | null>(null);
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    variant?: 'success' | 'error';
  } | null>(null);

  const lastSeqRef = useRef<number>(0);
  const t = TRANSLATIONS[lang];

  const applySnapshot = useCallback((snapshot: ApiStateSnapshot) => {
    setNodes(snapshot.nodes);
    setListings(snapshot.listings);
    setPings(snapshot.pings);
    setDispatches(snapshot.dispatches);
    lastSeqRef.current = snapshot.lastSeq;
  }, []);

  const clearSessionState = useCallback(() => {
    setCurrentUser(null);
    setNodes([]);
    setListings([]);
    setPings([]);
    setDispatches([]);
    setAnalytics(null);
    setActiveTab('finder');
    setSyncStatus('offline');
    setLoadingState(false);
    lastSeqRef.current = 0;
  }, []);

  const refreshAnalytics = useCallback(async () => {
    if (currentUser?.role !== 'admin') {
      setAnalytics(null);
      return;
    }
    setAnalyticsLoading(true);
    try {
      const data = await api.getAnalytics();
      setAnalytics(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSessionState();
      }
    } finally {
      setAnalyticsLoading(false);
    }
  }, [clearSessionState, currentUser?.role]);

  const refreshState = useCallback(async () => {
    try {
      const isAdminUser = currentUser?.role === 'admin';
      const [snapshot, analyticsData] = await Promise.all([
        api.getState(),
        isAdminUser ? api.getAnalytics().catch(() => null) : Promise.resolve(null),
      ]);
      applySnapshot(snapshot);
      if (isAdminUser && analyticsData) setAnalytics(analyticsData);
      if (!isAdminUser) setAnalytics(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSessionState();
      }
    }
  }, [applySnapshot, clearSessionState, currentUser?.role]);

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
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  // Check existing authenticated session on boot
  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) {
          setLoadingState(true);
          setSyncStatus('connecting');
          setCurrentUser(res.user);
        }
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load authoritative state & subscribe to SSE cross-device sync once signed in
  useEffect(() => {
    if (!currentUser) return;

    let cancelled = false;

    if (currentUser.role === 'buyer') {
      api
        .getPublicCatalog()
        .then((catalog) => {
          if (!cancelled) {
            applySnapshot({
              nodes: catalog.nodes,
              listings: catalog.listings,
              pings: [],
              dispatches: [],
              lastSeq: 0,
            });
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setToast({
              title: t.sync.errorTitle,
              subtitle:
                err instanceof Error ? err.message : 'Unable to load inventory from backend.',
              variant: 'error',
            });
            setLoadingState(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    api
      .getState()
      .then((snapshot) => {
        if (!cancelled) applySnapshot(snapshot);
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 401) {
            clearSessionState();
            return;
          }
          setToast({
            title: t.sync.errorTitle,
            subtitle:
              err instanceof Error ? err.message : 'Unable to load inventory from backend.',
            variant: 'error',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingState(false);
      });

    if (currentUser.role === 'admin') {
      api
        .getAnalytics()
        .then((data) => {
          if (!cancelled) setAnalytics(data);
        })
        .catch(() => {
          // Non-fatal on initial load; user can refresh in Analytics tab
        });
    } else {
      setAnalytics(null);
    }

    const eventSource = new EventSource('/api/events', { withCredentials: true });
    eventSource.addEventListener('connected', () => {
      if (!cancelled) setSyncStatus('live');
    });
    eventSource.addEventListener('state_changed', () => {
      if (!cancelled) {
        setChatRefreshSignal((prev) => prev + 1);
        void refreshState();
      }
    });
    eventSource.onerror = () => {
      if (!cancelled) setSyncStatus('offline');
    };

    return () => {
      cancelled = true;
      eventSource.close();
    };
  }, [currentUser, applySnapshot, clearSessionState, refreshState, t.sync.errorTitle]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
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
      dispatches
        .filter((d) => d.status === 'delivered_line_restarted')
        .reduce(
          (sum, d) => sum + d.estimatedDowntimeCostPerHrInr * d.hoursSaved,
          0
        ),
    [dispatches]
  );

  const showError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      clearSessionState();
      return;
    }
    setToast({
      title: fallback,
      subtitle: err instanceof Error ? err.message : 'Please try again.',
      variant: 'error',
    });
  };

  const handlePingListing = async (result: MatchResult) => {
    try {
      const res = await api.createPing(result.listing.id, 1, lang);
      setPings((prev) => [res.ping, ...prev.filter((p) => p.id !== res.ping.id)]);
      setToast({
        title: t.toasts.pingSentTitle(res.node.name),
        subtitle: t.toasts.pingSentSub(res.node.contactPerson, res.node.avgConfirmMins),
        variant: 'success',
      });
    } catch (err) {
      showError(err, 'Could not send availability check');
    }
  };

  const handleConfirmDispatch = async ({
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
    try {
      const res = await api.createDispatch({
        listingId: match.listing.id,
        quantity,
        deliveryMode,
        downtimeCostPerHr,
        lang,
      });
      setDispatches((prev) => [
        res.dispatch,
        ...prev.filter((d) => d.id !== res.dispatch.id),
      ]);
      setListings((prev) =>
        prev.map((l) => (l.id === res.listing.id ? res.listing : l))
      );
      void refreshAnalytics();
      setDispatchTarget(null);
      setActiveTab('dispatch');
      setToast({
        title: t.toasts.dispatchTitle(res.dispatch.gatePassOtp, res.dispatch.deliveryOtp),
        subtitle: t.toasts.dispatchSub(res.dispatch.etaMinutes, match.node.name),
        variant: 'success',
      });
    } catch (err) {
      showError(
        err,
        err instanceof ApiError && err.status === 409
          ? 'Stock conflict — please refresh'
          : 'Could not arrange pickup'
      );
      if (err instanceof ApiError && err.status === 409) {
        void refreshState();
      }
    }
  };

  const handleAdvanceDispatch = async (id: string) => {
    try {
      const res = await api.advanceDispatch(id);
      setDispatches((prev) =>
        prev.map((d) => (d.id === res.dispatch.id ? res.dispatch : d))
      );
      void refreshAnalytics();
    } catch (err) {
      showError(err, 'Could not update dispatch status');
    }
  };

  const handleVerifyDispatchCode = async (
    id: string,
    codeType: 'pickup' | 'delivery',
    code: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.verifyDispatchCode(id, codeType, code);
      setDispatches((prev) =>
        prev.map((d) => (d.id === res.dispatch.id ? res.dispatch : d))
      );
      setToast({
        title: t.toasts.codeVerifiedTitle(codeType),
        subtitle: t.toasts.codeVerifiedSub(
          res.dispatch.id,
          res.dispatch.pickupCodeVerified && res.dispatch.deliveryCodeVerified
        ),
        variant: 'success',
      });
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Verification failed.';
      if (err instanceof ApiError && err.status === 401) {
        clearSessionState();
      }
      return { ok: false, error: message };
    }
  };

  const handleRespondPing = async (id: string, confirmed: boolean): Promise<boolean> => {
    try {
      const res = await api.respondPing(id, confirmed, lang);
      setPings((prev) => prev.map((p) => (p.id === res.ping.id ? res.ping : p)));
      if (res.listing) {
        const updatedListing = res.listing;
        setListings((prev) =>
          prev.map((l) => (l.id === updatedListing.id ? updatedListing : l))
        );
      }
      return true;
    } catch (err) {
      showError(err, 'Could not submit store reply');
      return false;
    }
  };

  const handlePublishListings = async (
    newListings: SparePartListing[],
    newNode?: IndustrialNode
  ) => {
    try {
      const res = await api.publishBulkListings(newListings, newNode);
      if (res.node) {
        const created = res.node;
        setNodes((prev) => [...prev, created]);
        setFocusedNodeId(created.id);
      }
      setListings((prev) => [...res.listings, ...prev]);
      void refreshAnalytics();
      setToast({
        title: t.toasts.publishedTitle(res.listings.length, res.node?.name),
        subtitle: t.toasts.publishedSub,
        variant: 'success',
      });
    } catch (err) {
      showError(err, 'Could not publish inventory');
    }
  };

  const handleResetDemo = async () => {
    try {
      const res = await api.resetDemo();
      applySnapshot(res.state);
      void refreshAnalytics();
      setFocusedNodeId(undefined);
      setToast({
        title: t.toasts.resetTitle,
        subtitle: t.toasts.resetSub,
        variant: 'success',
      });
    } catch (err) {
      showError(err, 'Could not reset demo data');
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout network error and clear client state
    }
    clearSessionState();
    setActiveTab('finder');
  };

  const handleTogglePrivacy = async () => {
    if (!currentUser) return;
    const nextPrivacy = !currentUser.privacyMode;
    try {
      const res = await api.updatePrivacyMode(nextPrivacy);
      setCurrentUser((prev) => (prev ? { ...prev, privacyMode: res.privacyMode } : prev));
    } catch (err) {
      showError(err, 'Could not update profile privacy');
    }
  };

  const handleTogglePartVisibility = async (listing: SparePartListing) => {
    try {
      const res = await api.updateListing(listing.id, {
        isHidden: !listing.isHidden,
        expectedVersion: listing.version,
      });
      setListings((prev) =>
        prev.map((item) => (item.id === res.listing.id ? res.listing : item))
      );
    } catch (err) {
      showError(err, 'Could not update part visibility');
    }
  };

  const handleAddToCart = (listing: SparePartListing, node: IndustrialNode) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.listing.id === listing.id);
      if (existing) {
        return prev.map((c) =>
          c.listing.id === listing.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [...prev, { listing, node, qty: 1 }];
    });
    setToast({
      title: 'Added to Cart',
      subtitle: `${listing.partName} (${node.name})`,
    });
  };

  const handleCheckoutCart = () => {
    if (cart.length === 0) return;
    if (
      currentUser?.role === 'buyer' &&
      (!buyerPhone.trim() || !buyerFactory.trim() || !buyerEmail.trim())
    ) {
      showError(
        new Error('Please fill Phone, Factory Name, and Email to complete your order.'),
        'Missing Buyer Details'
      );
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const newOrders: DispatchOrder[] = cart.map((item, idx) => {
      const otp = String(Math.floor(1000 + Math.random() * 9000));
      const orderId = `disp-cart-${Date.now()}-${idx}`;
      return {
        id: orderId,
        listingId: item.listing.id,
        buyerTenantId: currentUser?.tenantId || null,
        buyerUserId: currentUser?.id || null,
        buyerName:
          currentUser?.privacyMode
            ? 'Factory XYZ'
            : currentUser?.role === 'buyer'
              ? `${currentUser.name} (${buyerFactory.trim()})`
              : currentUser?.name || 'Buyer',
        supplierTenantId: item.node.id,
        partName: item.listing.partName,
        sku: item.listing.normalizedSku,
        fromNodeName: item.node.name,
        fromPlot: item.node.plot,
        distanceKm: item.node.distanceKm,
        etaMinutes: item.node.etaMinutes || 20,
        quantity: item.qty,
        deliveryMode: 'Factory Runner (Own Bike)',
        gatePassOtp: otp,
        deliveryOtp: otp,
        pickupCodeVerified: false,
        deliveryCodeVerified: false,
        status: 'runner_dispatched',
        createdAt: nowIso,
        estimatedDowntimeCostPerHrInr: 12000,
        hoursSaved: 2,
        history: [
          {
            id: `evt-${orderId}`,
            dispatchId: orderId,
            eventType: 'order_created',
            actorRole: 'buyer',
            actorName: currentUser?.name || 'Buyer',
            note: `Order placed via Cart · Delivery OTP ${otp}`,
            createdAt: nowIso,
          },
        ],
      };
    });

    setDispatches((prev) => [...newOrders, ...prev]);
    if (currentUser?.role === 'buyer') {
      void api.saveBuyerLead({
        name: currentUser.name,
        phone: buyerPhone.trim(),
        factoryName: buyerFactory.trim(),
        email: buyerEmail.trim(),
      });
    }
    setCart([]);
    setCartOpen(false);
    setActiveTab('dispatch');
    setToast({
      title: 'Order Placed & Linked to Deliveries',
      subtitle: `${newOrders.length} item(s) moved to Pickups & Deliveries with OTP.`,
    });
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center transition-colors">
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-xs">
          <RefreshCw className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
          {t.sync.syncing}
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGate
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={(user) => {
          setLoadingState(true);
          setSyncStatus('connecting');
          setCurrentUser(user);
        }}
      />
    );
  }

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
    ...(currentUser.role !== 'buyer'
      ? [
          {
            key: 'ingest' as TabKey,
            label: t.nav.ingest,
            icon: <PlusCircle className="h-4 w-4" />,
          },
        ]
      : []),
    {
      key: 'dispatch',
      label: currentUser.role === 'buyer' ? 'History & Deliveries' : t.nav.dispatch,
      icon: <Truck className="h-4 w-4" />,
      badge: pendingPingsCount + activeDispatchCount,
    },
    ...(currentUser.role === 'admin'
      ? [
          {
            key: 'growth' as TabKey,
            label: t.nav.growth,
            icon: <MapIcon className="h-4 w-4" />,
          },
          {
            key: 'analytics' as TabKey,
            label: t.nav.analytics,
            icon: <BarChart3 className="h-4 w-4" />,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors">
      {/* Header */}
      <header className="relative sm:sticky sm:top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="flex flex-col items-start gap-2">
              <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {t.appName}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      syncStatus === 'live'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : syncStatus === 'connecting'
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {syncStatus === 'live' ? (
                      <Wifi className="h-3 w-3" />
                    ) : syncStatus === 'connecting' ? (
                      <RefreshCw className="h-3 w-3 animate-spin" />
                    ) : (
                      <WifiOff className="h-3 w-3" />
                    )}
                    {syncStatus === 'live'
                      ? t.sync.live
                      : syncStatus === 'connecting'
                        ? t.sync.syncing
                        : t.sync.offline}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.appTagline}</p>
              </div>
            </div>

              {/* Downtime Saved Pill with hover "i" definition tooltip */}
              <div className="relative inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span className="text-emerald-800 dark:text-emerald-300">{t.downtimeSaved}</span>
                <strong className="text-emerald-900 dark:text-emerald-200">
                  ₹{(totalDowntimeSavedInr / 100000).toFixed(2)}L
                </strong>
                <div className="group relative flex items-center ml-0.5">
                  <button
                    type="button"
                    aria-label={
                      lang === 'mr'
                        ? 'डाउनटाइम बचत म्हणजे काय?'
                        : 'What is Downtime Saved?'
                    }
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 focus:outline-none cursor-help"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>
                  <div className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-2 w-72 z-50 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl text-left">
                    <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100 mb-1">
                      {lang === 'mr' ? 'डाउनटाइम बचत म्हणजे काय?' : 'What is Downtime Saved?'}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {lang === 'mr'
                        ? 'बाहेरून पार्ट मागवण्याऐवजी स्थानिक पातळीवर त्वरित पार्ट मिळवल्यामुळे वाचलेला अंदाजित उत्पादन तोटा. फक्त डिलिव्हर झालेल्या ऑर्डर्समधील (प्रति तास डाउनटाइम खर्च × वाचलेले तास) याची बेरीज करून ही रक्कम मोजली जाते.'
                        : 'Estimated factory production loss avoided by sourcing urgent spare parts locally instead of waiting for outstation delivery. Calculated as the sum of (downtime cost/hr × hours saved) for delivered orders.'}
                    </p>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-300 font-medium">
                      {lang === 'mr'
                        ? 'उदाहरण: जर मशीन थांबण्याचा खर्च ₹35,000/तास असेल आणि स्थानिक पार्टमुळे 14 तास वाचले, तर ₹35,000 × 14 = ₹4.90L बचत होते.'
                        : 'Example: If a stopped line costs ₹35,000/hr and local pickup saves 14 hrs, you save ₹35,000 × 14 = ₹4.90L.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2 ml-auto">
              {currentUser.role === 'admin' && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    title={t.reset}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.reset}
                  </button>
                  <div className="group relative flex items-center ml-0.5">
                    <button
                      type="button"
                      aria-label={lang === 'mr' ? 'रीसेट म्हणजे काय?' : 'What does Reset do?'}
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 focus:outline-none cursor-help"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                    <div className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-72 z-50 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl text-left font-normal">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100 mb-1">
                        {lang === 'mr' ? 'डेमो डेटा रीसेट' : 'Reset Demo Data'}
                      </p>
                      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {lang === 'mr'
                          ? 'फक्त क्लस्टर अॅडमिनसाठी: सर्व इन्व्हेंटरी, ऑर्डर्स आणि नोट्स पुन्हा सुरुवातीच्या डेमो स्थितीवर आणते.'
                          : 'Cluster Admin only: Restores all inventory, orders, and nodes back to the initial demo state.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
              {/* Light / Dark Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? t.theme.toLight : t.theme.toDark}
                aria-label={theme === 'dark' ? t.theme.toLight : t.theme.toDark}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">{t.theme.light}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-indigo-600" />
                    <span className="hidden sm:inline">{t.theme.dark}</span>
                  </>
                )}
              </button>

              {/* Language Switcher: English / मराठी (placed right next to account toggle) */}
              <div
                className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5"
                role="group"
                aria-label="Language selector"
              >
                <span className="px-2 text-slate-500 dark:text-slate-400 hidden sm:inline-flex items-center">
                  <Languages className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang('mr')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    lang === 'mr'
                      ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  मराठी
                </button>
              </div>

                {/* Cart Button (for all non-admin accounts) */}
                {currentUser.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <ShoppingCart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="hidden sm:inline">Cart</span>
                    {cart.length > 0 && (
                      <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {cart.reduce((sum, c) => sum + c.qty, 0)}
                      </span>
                    )}
                  </button>
                )}

              {/* Account Toggle Dropdown (extreme right, with Logout inside) */}
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  <UserCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-100 max-w-[140px] truncate hidden sm:inline">
                    {currentUser.name}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      currentUser.role === 'admin'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                        : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300'
                    }`}
                  >
                    {currentUser.role === 'admin' ? t.auth.roleAdmin : t.auth.roleMember}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                      accountMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-64 z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-xl"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {currentUser.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {currentUser.privacyMode
                          ? currentUser.email.replace(/^(.)(.*)(@.*)$/, '$1***$3')
                          : currentUser.email}
                      </p>
                      {currentUser.tenantName && (
                        <p className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium truncate mt-1">
                          {currentUser.privacyMode ? 'XXXXXX' : currentUser.tenantName}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleTogglePrivacy()}
                      className="mt-1 w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {currentUser.privacyMode ? (
                          <EyeOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        Profile Privacy
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          currentUser.privacyMode
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                        }`}
                      >
                        {currentUser.privacyMode ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleLogout();
                      }}
                      className="mt-1 w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/60 transition cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {t.signOut}
                    </button>
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <nav className="flex flex-wrap items-center gap-1.5 pb-3">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectTab(item.key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'bg-white text-indigo-700'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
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
        {loadingState && nodes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-600 dark:text-slate-300">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
            {t.sync.syncing}
          </div>
        ) : (
          <>
            {activeTab === 'finder' && (
              <EmergencyFinder
                lang={lang}
                listings={listings.filter((l) => l.quantity > 0)}
                nodes={nodes}
                onPingListing={handlePingListing}
                onStartDispatch={(result) => setDispatchTarget(result)}
                onAddToCart={currentUser.role !== 'admin' ? handleAddToCart : undefined}
                pingedListingIds={pingedListingIds}
              />
            )}

            {activeTab === 'ingest' && (
              <IngestionStudio
                lang={lang}
                currentUser={currentUser}
                nodes={nodes}
                listings={listings}
                onTogglePartVisibility={handleTogglePartVisibility}
                onPublishListings={handlePublishListings}
                onViewMap={(nodeId) => {
                  if (nodeId) setFocusedNodeId(nodeId);
                  if (currentUser.role === 'admin') {
                    setActiveTab('growth');
                  } else {
                    setActiveTab('finder');
                  }
                }}
              />
            )}

            {activeTab === 'dispatch' && (
              <DispatchAndInbox
                lang={lang}
                privacyMode={Boolean(currentUser.privacyMode)}
                currentUser={currentUser}
                nodes={nodes}
                dispatches={dispatches}
                pings={pings}
                onAdvanceDispatch={handleAdvanceDispatch}
                onVerifyDispatchCode={handleVerifyDispatchCode}
                onRespondPing={handleRespondPing}
                chatRefreshSignal={chatRefreshSignal}
              />
            )}

            {activeTab === 'growth' && currentUser.role === 'admin' && (
              <ClusterMapGrowth
                key={focusedNodeId || 'default-map'}
                lang={lang}
                nodes={nodes}
                listings={listings.filter((l) => l.quantity > 0)}
                focusedNodeId={focusedNodeId}
              />
            )}

            {activeTab === 'analytics' && currentUser.role === 'admin' && (
              <ClusterAnalytics
                lang={lang}
                analytics={analytics}
                loading={analyticsLoading}
                onRefresh={() => void refreshAnalytics()}
              />
            )}
          </>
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

      {/* Cart Modal */}
      {cartOpen && currentUser.role !== 'admin' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Your Spare Parts Cart ({cart.reduce((s, c) => s + c.qty, 0)})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Your cart is empty. Add parts from Find a Part.
              </p>
            ) : (
              <div className="mt-3 space-y-3 max-h-60 overflow-y-auto">
                {cart.map((item) => (
                  <div
                    key={item.listing.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.listing.partName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.node.name} · Qty: {item.qty}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => prev.filter((c) => c.listing.id !== item.listing.id))
                      }
                      className="text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            {cart.length > 0 && currentUser.role === 'buyer' && (
              <div className="mt-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Buyer Checkout Details
                </p>
                <input
                  type="text"
                  value={buyerFactory}
                  onChange={(e) => setBuyerFactory(e.target.value)}
                  placeholder="Factory / Company Name *"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="Email Address *"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleCheckoutCart}
                className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
              >
                Place Order & Get Delivery OTP
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl border bg-white dark:bg-slate-900 px-4 py-3 text-slate-900 dark:text-slate-100 shadow-xl ${
            toast.variant === 'error'
              ? 'border-red-300 dark:border-red-800'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        >
          <div className="flex items-start gap-3">
            {toast.variant === 'error' ? (
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold">{toast.title}</div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{toast.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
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
