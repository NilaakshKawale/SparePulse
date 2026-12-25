export type IndustrialZone = 'Hingna MIDC' | 'MIHAN SEZ' | 'Butibori MIDC';

export type NodeType = 'Factory Store' | 'Local Dealer' | 'Repair Shop';

export type DataSourceType =
  | 'live_verified'
  | 'spreadsheet_import'
  | 'paper_ocr'
  | 'whatsapp_note';

export type PartCategory =
  | 'Bearing'
  | 'Sensor'
  | 'Belt & Pulley'
  | 'Valve & Pneumatic'
  | 'Motor & Drive'
  | 'Electrical & Switchgear'
  | 'Other';

export interface IndustrialNode {
  id: string;
  name: string;
  type: NodeType;
  zone: IndustrialZone;
  plot: string;
  /** Short branch identifier (e.g. HNG-J14, MIH-S8) */
  branchCode?: string;
  /** Factory/dealer tax registration identifier */
  gstin?: string;
  /** Operating shift schedule */
  shiftHours?: string;
  /** Recommended pickup counter / gate */
  dispatchBay?: string;
  /** Core spare-part capabilities */
  capabilities?: string[];
  /** Daily urgent order throughput capacity */
  maxDailyOrders?: number;
  /** Real-world geo coordinates (WGS84) */
  geoLat?: number;
  geoLng?: number;
  /** Approximate distance from buyer's plant (Hingna MIDC Sector J) in km */
  distanceKm: number;
  /** Estimated courier/runner travel time in minutes */
  etaMinutes: number;
  phone: string;
  contactPerson: string;
  responseRatePct: number;
  avgConfirmMins: number;
  /** Coordinates on the cluster SVG map (0-1000 x 0-560) */
  mapX: number;
  mapY: number;
  verifiedSince: string;
}

export interface ClusterAnalytics {
  totals: {
    nodes: number;
    inStockSkus: number;
    outOfStockSkus: number;
    totalUnits: number;
    inventoryValueInr: number;
    activeDispatches: number;
    completedDispatches: number;
    pendingPings: number;
    downtimeSavedInr: number;
    totalDailyCapacity: number;
  };
  byZone: Array<{
    zone: IndustrialZone;
    nodes: number;
    skus: number;
    units: number;
    valueInr: number;
    avgEtaMins: number;
  }>;
  byCategory: Array<{
    category: PartCategory;
    skus: number;
    units: number;
    valueInr: number;
  }>;
  bySource: Array<{
    source: DataSourceType;
    skus: number;
    pct: number;
  }>;
  topNodes: Array<{
    nodeId: string;
    name: string;
    branchCode: string;
    zone: IndustrialZone;
    type: NodeType;
    skus: number;
    units: number;
    valueInr: number;
    responseRatePct: number;
    shiftHours: string;
  }>;
}

export interface SparePartListing {
  id: string;
  nodeId: string;
  /** Original messy string as typed in spreadsheet, paper log, or WhatsApp */
  rawLabel: string;
  /** Cleaned / standardized display name */
  partName: string;
  /** Normalized canonical SKU if detected */
  normalizedSku: string;
  /** Raw SKU string from source */
  rawSku?: string;
  brand?: string;
  category: PartCategory;
  quantity: number;
  isQtyApproximate?: boolean;
  unit: string;
  condition: 'New Sealed' | 'Surplus Unused' | 'Tested Working' | 'Unverified';
  binLocation?: string;
  priceInr?: number;
  isHidden?: boolean;
  dataSource: DataSourceType;
  lastUpdatedLabel: string;
  /** Hours since last confirmed */
  hoursSinceConfirmed: number;
  notes?: string;
  /** Optimistic concurrency version managed by the backend datastore */
  version?: number;
}

export type MatchDetail =
  | { kind: 'all_stock' }
  | { kind: 'exact_sku'; sku: string }
  | {
      kind: 'normalized_sku';
      query: string;
      matchedSku: string;
      ocrFixed: boolean;
    }
  | { kind: 'partial_sku'; matchedSku: string }
  | {
      kind: 'dimension_alias';
      queryUnit: string;
      listingUnit: string;
      groupLabel: string;
    }
  | { kind: 'synonym_or_text'; matchedTerms: string[] };

export interface MatchResult {
  listing: SparePartListing;
  node: IndustrialNode;
  confidence: number; // 0 - 100
  matchType: 'exact_sku' | 'normalized_sku' | 'alias_unit' | 'fuzzy_text';
  matchReasons: string[];
  matchDetails?: MatchDetail[];
  trustScore: number; // 0 - 100
  compositeScore: number;
}

export type UserRole = 'admin' | 'member' | 'buyer';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId: string | null;
  tenantName?: string | null;
  privacyMode?: boolean;
}

export interface ApiStateSnapshot {
  nodes: IndustrialNode[];
  listings: SparePartListing[];
  pings: StockPing[];
  dispatches: DispatchOrder[];
  lastSeq: number;
}

export type PingStatus =
  | 'pending_reply'
  | 'confirmed_held'
  | 'out_of_stock';

export interface StockPing {
  id: string;
  listingId: string;
  requesterTenantId?: string | null;
  supplierTenantId?: string;
  partName: string;
  sku: string;
  nodeName: string;
  nodePhone: string;
  requestedQty: number;
  status: PingStatus;
  createdAt: string;
  replyNote?: string;
  holdExpiresInMins?: number;
}

export interface EncryptedPingMessage {
  id: string;
  pingId: string;
  senderTenantId: string | null;
  senderUserId: string;
  senderRole: 'buyer' | 'seller';
  senderName: string;
  ciphertext: string;
  iv: string;
  alg: string;
  createdAt: string;
}

export interface DecryptedPingMessage extends EncryptedPingMessage {
  text: string;
  decryptFailed?: boolean;
}

export type DispatchStatus =
  | 'requested'
  | 'confirmed_on_shelf'
  | 'runner_dispatched'
  | 'delivered_line_restarted';

export type DeliveryMode =
  | 'Factory Runner (Own Bike)'
  | 'Hyperlocal Porter Van'
  | 'Dealer Express';

export type DispatchEventType =
  | 'order_created'
  | 'pickup_code_verified'
  | 'delivery_code_verified'
  | 'status_changed'
  | 'delivered_closed';

export interface DispatchEvent {
  id: string;
  dispatchId: string;
  eventType: DispatchEventType;
  actorRole: 'buyer' | 'seller' | 'admin' | 'system';
  actorName: string;
  note: string;
  createdAt: string;
}

export interface DispatchOrder {
  id: string;
  listingId: string;
  buyerTenantId?: string | null;
  buyerUserId?: string | null;
  buyerName?: string;
  supplierTenantId?: string;
  partName: string;
  sku: string;
  fromNodeName: string;
  fromPlot: string;
  distanceKm: number;
  etaMinutes: number;
  quantity: number;
  deliveryMode: DeliveryMode;
  gatePassOtp: string;
  deliveryOtp: string;
  pickupCodeVerified: boolean;
  pickupVerifiedAt?: string | null;
  pickupVerifiedBy?: string | null;
  deliveryCodeVerified: boolean;
  deliveryVerifiedAt?: string | null;
  deliveryVerifiedBy?: string | null;
  deliveredAt?: string | null;
  status: DispatchStatus;
  createdAt: string;
  estimatedDowntimeCostPerHrInr: number;
  hoursSaved: number;
  history: DispatchEvent[];
}

export interface ParsedIngestionItem {
  id: string;
  rawLine: string;
  partName: string;
  rawSku: string;
  normalizedSku: string;
  category: PartCategory;
  quantity: number;
  isQtyApproximate: boolean;
  binLocation: string;
  condition: SparePartListing['condition'];
  parseConfidence: number;
  warnings: string[];
  selected: boolean;
}
