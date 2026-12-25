import type {
  ApiStateSnapshot,
  AuthUser,
  ClusterAnalytics,
  DeliveryMode,
  DispatchOrder,
  EncryptedPingMessage,
  IndustrialNode,
  IndustrialZone,
  NodeType,
  SparePartListing,
  StockPing,
} from '../types/spare';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface DemoAccountInfo {
  email: string;
  name: string;
  role: 'admin' | 'member';
  tenantId: string | null;
  passwordHint: string;
}

export interface PublicStats {
  nodes: number;
  listings: number;
  orders: number;
  demoAccounts: DemoAccountInfo[];
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(data.error || 'REQUEST_FAILED'),
      String(data.message || `Request failed (${res.status})`),
      data.details
    );
  }

  return data as T;
}

export const api = {
  getPublicStats: () => request<PublicStats>('/api/public/stats'),

  getMe: () => request<{ user: AuthUser }>('/api/auth/me'),

  login: (email: string, password: string) =>
    request<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    storeName: string;
    storeType: NodeType;
    storeZone: IndustrialZone;
    storePlot: string;
    storePhone: string;
  }) =>
    request<{ user: AuthUser; token: string; node: IndustrialNode }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getState: () => request<ApiStateSnapshot>('/api/state'),

  getAnalytics: () => request<ClusterAnalytics>('/api/analytics'),

  getNearbyNodes: (lat: number, lng: number, radiusKm = 50) =>
    request<{ origin: { lat: number; lng: number; radiusKm: number }; nodes: IndustrialNode[] }>(
      `/api/nodes/nearby?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&radiusKm=${encodeURIComponent(String(radiusKm))}`
    ),

  createPing: (listingId: string, requestedQty: number, lang: 'en' | 'mr') =>
    request<{ ping: StockPing; node: IndustrialNode; seq: number }>('/api/pings', {
      method: 'POST',
      body: JSON.stringify({ listingId, requestedQty, lang }),
    }),

  getPingMessages: (pingId: string) =>
    request<{ pingId: string; messages: EncryptedPingMessage[] }>(
      `/api/pings/${encodeURIComponent(pingId)}/messages`
    ),

  sendPingMessage: (
    pingId: string,
    payload: { ciphertext: string; iv: string; alg: 'AES-256-GCM' }
  ) =>
    request<{ message: EncryptedPingMessage; seq: number }>(
      `/api/pings/${encodeURIComponent(pingId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  respondPing: (id: string, confirmed: boolean, lang: 'en' | 'mr') =>
    request<{ ping: StockPing; listing: SparePartListing | null; seq: number }>(
      `/api/pings/${encodeURIComponent(id)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ confirmed, lang }),
      }
    ),

  createDispatch: (payload: {
    listingId: string;
    quantity: number;
    deliveryMode: DeliveryMode;
    downtimeCostPerHr: number;
    lang: 'en' | 'mr';
  }) =>
    request<{ dispatch: DispatchOrder; listing: SparePartListing; seq: number }>(
      '/api/dispatches',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  advanceDispatch: (id: string) =>
    request<{ dispatch: DispatchOrder; seq: number | null }>(
      `/api/dispatches/${encodeURIComponent(id)}/advance`,
      { method: 'POST' }
    ),

  verifyDispatchCode: (id: string, codeType: 'pickup' | 'delivery', code: string) =>
    request<{ dispatch: DispatchOrder; seq: number }>(
      `/api/dispatches/${encodeURIComponent(id)}/verify-code`,
      {
        method: 'POST',
        body: JSON.stringify({ codeType, code }),
      }
    ),

  publishBulkListings: (listings: SparePartListing[], newNode?: IndustrialNode) =>
    request<{ node: IndustrialNode | null; listings: SparePartListing[]; seq: number }>(
      '/api/listings/bulk',
      {
        method: 'POST',
        body: JSON.stringify({ listings, newNode: newNode || null }),
      }
    ),

  updateListing: (
    id: string,
    patch: {
      quantity?: number;
      priceInr?: number | null;
      condition?: SparePartListing['condition'];
      binLocation?: string;
      isHidden?: boolean;
      expectedVersion?: number;
    }
  ) =>
    request<{ listing: SparePartListing; seq: number }>(
      `/api/listings/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  updatePrivacyMode: (privacyMode: boolean) =>
    request<{ privacyMode: boolean }>('/api/auth/privacy', {
      method: 'PATCH',
      body: JSON.stringify({ privacyMode }),
    }),

  getPublicCatalog: () =>
    request<{ nodes: IndustrialNode[]; listings: SparePartListing[] }>('/api/public/catalog'),

  saveBuyerLead: (lead: { name: string; phone: string; factoryName: string; email: string }) =>
    request<{ lead: { id: string } }>('/api/public/buyer-lead', {
      method: 'POST',
      body: JSON.stringify(lead),
    }),

  getBuyerLeads: () =>
    request<{
      leads: Array<{
        id: string;
        name: string;
        phone: string;
        factoryName: string;
        email: string;
        createdAt: string;
      }>;
    }>('/api/admin/buyer-leads'),

  resetDemo: () =>
    request<{ state: ApiStateSnapshot; seq: number }>('/api/admin/reset', {
      method: 'POST',
    }),
};
