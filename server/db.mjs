import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.mjs';
import { estimateEtaMinutes, haversineKm } from './geo.mjs';
import {
  SEED_DISPATCHES,
  SEED_LISTINGS,
  SEED_NODES,
  SEED_PINGS,
} from './seedData.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.join(__dirname, 'data', 'sparepulse.sqlite');

export const DISPATCH_SEQUENCE = [
  'requested',
  'confirmed_on_shelf',
  'runner_dispatched',
  'delivered_line_restarted',
];

export const DEMO_USERS = [
  {
    id: 'user-admin',
    email: 'admin@sparepulse.local',
    name: 'Cluster Admin (Nagpur Belt)',
    role: 'admin',
    tenantId: null,
    password: process.env.SPAREPULSE_ADMIN_PASSWORD || 'admin1234',
  },
  {
    id: 'user-mahalaxmi',
    email: 'suresh@mahalaxmibearings.in',
    name: 'Suresh Agrawal',
    role: 'member',
    tenantId: 'node-mahalaxmi-bearing',
    password: process.env.SPAREPULSE_DEMO_PASSWORD || 'demo1234',
  },
  {
    id: 'user-vidarbha',
    email: 'ramesh@vidarbhapack.in',
    name: 'Ramesh Deshmukh',
    role: 'member',
    tenantId: 'node-vidarbha-pack',
    password: process.env.SPAREPULSE_DEMO_PASSWORD || 'demo1234',
  },
];

export class HttpError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function openDatabase(dbPath = process.env.SPAREPULSE_DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  ensureSeeded(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      zone TEXT NOT NULL,
      plot TEXT NOT NULL,
      branch_code TEXT,
      gstin TEXT,
      shift_hours TEXT,
      dispatch_bay TEXT,
      capabilities_json TEXT,
      max_daily_orders INTEGER NOT NULL DEFAULT 15,
      geo_lat REAL,
      geo_lng REAL,
      distance_km REAL NOT NULL,
      eta_minutes INTEGER NOT NULL,
      phone TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      response_rate_pct INTEGER NOT NULL DEFAULT 95,
      avg_confirm_mins INTEGER NOT NULL DEFAULT 5,
      map_x REAL NOT NULL,
      map_y REAL NOT NULL,
      verified_since TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
      tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
      privacy_mode INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      raw_label TEXT NOT NULL,
      part_name TEXT NOT NULL,
      normalized_sku TEXT NOT NULL,
      raw_sku TEXT,
      brand TEXT,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity >= 0),
      is_qty_approximate INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'pcs',
      condition TEXT NOT NULL,
      bin_location TEXT,
      price_inr REAL,
      data_source TEXT NOT NULL,
      last_updated_label TEXT NOT NULL,
      hours_since_confirmed REAL NOT NULL DEFAULT 0,
      notes TEXT,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_listings_tenant ON listings(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_listings_sku ON listings(normalized_sku);
  `);

  try {
    db.exec('ALTER TABLE users ADD COLUMN privacy_mode INTEGER NOT NULL DEFAULT 0');
  } catch {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE listings ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0');
  } catch {
    // Column already exists
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS guest_buyers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      factory_name TEXT,
      email TEXT,
      created_at TEXT NOT NULL
    );
  `);

  db.exec(`

    CREATE TABLE IF NOT EXISTS pings (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      requester_tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
      supplier_tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      part_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      node_name TEXT NOT NULL,
      node_phone TEXT NOT NULL,
      requested_qty INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending_reply', 'confirmed_held', 'out_of_stock')),
      reply_note TEXT,
      hold_expires_in_mins INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pings_supplier ON pings(supplier_tenant_id);
    CREATE INDEX IF NOT EXISTS idx_pings_requester ON pings(requester_tenant_id);

    CREATE TABLE IF NOT EXISTS ping_messages (
      id TEXT PRIMARY KEY,
      ping_id TEXT NOT NULL REFERENCES pings(id) ON DELETE CASCADE,
      sender_tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
      sender_user_id TEXT NOT NULL,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('buyer', 'seller')),
      sender_name TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      iv TEXT NOT NULL,
      alg TEXT NOT NULL DEFAULT 'AES-256-GCM',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ping_messages_ping ON ping_messages(ping_id);

    CREATE TABLE IF NOT EXISTS dispatches (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      requester_tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
      buyer_user_id TEXT,
      buyer_name TEXT,
      supplier_tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      part_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      from_node_name TEXT NOT NULL,
      from_plot TEXT NOT NULL,
      distance_km REAL NOT NULL,
      eta_minutes INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      delivery_mode TEXT NOT NULL,
      gate_pass_otp TEXT NOT NULL,
      delivery_otp TEXT NOT NULL DEFAULT '0000',
      pickup_code_verified INTEGER NOT NULL DEFAULT 0,
      pickup_verified_at TEXT,
      pickup_verified_by TEXT,
      delivery_code_verified INTEGER NOT NULL DEFAULT 0,
      delivery_verified_at TEXT,
      delivery_verified_by TEXT,
      delivered_at TEXT,
      status TEXT NOT NULL CHECK (status IN ('requested', 'confirmed_on_shelf', 'runner_dispatched', 'delivered_line_restarted')),
      estimated_downtime_cost_per_hr_inr REAL NOT NULL,
      hours_saved REAL NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_dispatches_supplier ON dispatches(supplier_tenant_id);
    CREATE INDEX IF NOT EXISTS idx_dispatches_requester ON dispatches(requester_tenant_id);

    CREATE TABLE IF NOT EXISTS dispatch_events (
      id TEXT PRIMARY KEY,
      dispatch_id TEXT NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_dispatch_events_dispatch ON dispatch_events(dispatch_id);

    CREATE TABLE IF NOT EXISTS audit_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      entity_id TEXT,
      tenant_id TEXT,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function seedCoreData(db) {
  const nowIso = new Date().toISOString();
  const insertTenant = db.prepare(`
    INSERT INTO tenants (
      id, name, type, zone, plot, branch_code, gstin, shift_hours, dispatch_bay,
      capabilities_json, max_daily_orders, geo_lat, geo_lng,
      distance_km, eta_minutes, phone, contact_person,
      response_rate_pct, avg_confirm_mins, map_x, map_y, verified_since, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const n of SEED_NODES) {
    insertTenant.run(
      n.id,
      n.name,
      n.type,
      n.zone,
      n.plot,
      n.branchCode ?? null,
      n.gstin ?? null,
      n.shiftHours ?? '09:00–19:00',
      n.dispatchBay ?? 'Main Store Gate',
      JSON.stringify(n.capabilities ?? []),
      n.maxDailyOrders ?? 15,
      n.geoLat ?? null,
      n.geoLng ?? null,
      n.distanceKm,
      n.etaMinutes,
      n.phone,
      n.contactPerson,
      n.responseRatePct,
      n.avgConfirmMins,
      n.mapX,
      n.mapY,
      n.verifiedSince,
      nowIso
    );
  }

  const insertListing = db.prepare(`
    INSERT INTO listings (
      id, tenant_id, raw_label, part_name, normalized_sku, raw_sku, brand, category,
      quantity, is_qty_approximate, unit, condition, bin_location, price_inr,
      data_source, last_updated_label, hours_since_confirmed, notes, version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  for (const l of SEED_LISTINGS) {
    insertListing.run(
      l.id,
      l.nodeId,
      l.rawLabel,
      l.partName,
      l.normalizedSku,
      l.rawSku ?? null,
      l.brand ?? null,
      l.category,
      l.quantity,
      l.isQtyApproximate ? 1 : 0,
      l.unit,
      l.condition,
      l.binLocation ?? null,
      l.priceInr ?? null,
      l.dataSource,
      l.lastUpdatedLabel,
      l.hoursSinceConfirmed,
      l.notes ?? null,
      nowIso,
      nowIso
    );
  }

  const listingTenantById = new Map(SEED_LISTINGS.map((l) => [l.id, l.nodeId]));

  const insertPing = db.prepare(`
    INSERT INTO pings (
      id, listing_id, requester_tenant_id, supplier_tenant_id, part_name, sku,
      node_name, node_phone, requested_qty, status, reply_note, hold_expires_in_mins,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of SEED_PINGS) {
    insertPing.run(
      p.id,
      p.listingId,
      'node-vidarbha-pack',
      listingTenantById.get(p.listingId) || 'node-vidarbha-pack',
      p.partName,
      p.sku,
      p.nodeName,
      p.nodePhone,
      p.requestedQty,
      p.status,
      p.replyNote ?? null,
      p.holdExpiresInMins ?? null,
      p.createdAt,
      nowIso
    );
  }

  const insertDispatch = db.prepare(`
    INSERT INTO dispatches (
      id, listing_id, requester_tenant_id, buyer_user_id, buyer_name, supplier_tenant_id,
      part_name, sku, from_node_name, from_plot, distance_km, eta_minutes, quantity,
      delivery_mode, gate_pass_otp, delivery_otp,
      pickup_code_verified, pickup_verified_at, pickup_verified_by,
      delivery_code_verified, delivery_verified_at, delivery_verified_by,
      delivered_at, status, estimated_downtime_cost_per_hr_inr, hours_saved,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDispatchEvent = db.prepare(`
    INSERT INTO dispatch_events (
      id, dispatch_id, event_type, actor_role, actor_name, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const tenantNameById = new Map(SEED_NODES.map((n) => [n.id, n.name]));

  for (const d of SEED_DISPATCHES) {
    const buyerTenantId = d.buyerTenantId || 'node-vidarbha-pack';
    const buyerName = d.buyerName || tenantNameById.get(buyerTenantId) || 'Buyer Factory';
    const supplierTenantId =
      d.supplierTenantId || listingTenantById.get(d.listingId) || 'node-mahalaxmi-bearing';
    const deliveryOtp = d.deliveryOtp || generateDistinctOtp(d.gatePassOtp, d.id);
    const pickupVerified = d.pickupCodeVerified ? 1 : 0;
    const deliveryVerified = d.deliveryCodeVerified ? 1 : 0;
    const pickupVerifiedAt = pickupVerified ? nowIso : null;
    const deliveryVerifiedAt = deliveryVerified ? nowIso : null;
    const deliveredAt = d.status === 'delivered_line_restarted' ? nowIso : null;

    insertDispatch.run(
      d.id,
      d.listingId,
      buyerTenantId,
      null,
      buyerName,
      supplierTenantId,
      d.partName,
      d.sku,
      d.fromNodeName,
      d.fromPlot,
      d.distanceKm,
      d.etaMinutes,
      d.quantity,
      d.deliveryMode,
      d.gatePassOtp,
      deliveryOtp,
      pickupVerified,
      pickupVerifiedAt,
      pickupVerified ? d.pickupVerifiedBy || d.fromNodeName : null,
      deliveryVerified,
      deliveryVerifiedAt,
      deliveryVerified ? d.deliveryVerifiedBy || buyerName : null,
      deliveredAt,
      d.status,
      d.estimatedDowntimeCostPerHrInr,
      d.hoursSaved,
      d.createdAt,
      nowIso
    );

    insertDispatchEvent.run(
      `dev-${d.id}-1`,
      d.id,
      'order_created',
      'buyer',
      buyerName,
      `Ordered ${d.quantity}× ${d.partName} (${d.deliveryMode})`,
      nowIso
    );
    if (pickupVerified) {
      insertDispatchEvent.run(
        `dev-${d.id}-2`,
        d.id,
        'pickup_code_verified',
        'seller',
        d.pickupVerifiedBy || d.fromNodeName,
        `Pickup code ${d.gatePassOtp} verified at seller counter`,
        nowIso
      );
    }
    if (d.status === 'runner_dispatched' || d.status === 'delivered_line_restarted') {
      insertDispatchEvent.run(
        `dev-${d.id}-3`,
        d.id,
        'status_changed',
        'seller',
        d.fromNodeName,
        'Parcel handed over and on the way',
        nowIso
      );
    }
    if (deliveryVerified) {
      insertDispatchEvent.run(
        `dev-${d.id}-4`,
        d.id,
        'delivery_code_verified',
        'buyer',
        d.deliveryVerifiedBy || buyerName,
        `Delivery code ${deliveryOtp} verified on receipt`,
        nowIso
      );
    }
    if (d.status === 'delivered_line_restarted') {
      insertDispatchEvent.run(
        `dev-${d.id}-5`,
        d.id,
        'delivered_closed',
        'system',
        'SparePulse',
        'Both pickup and delivery codes verified — deal closed',
        nowIso
      );
    }
  }

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, password_hash, name, role, tenant_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of DEMO_USERS) {
    insertUser.run(
      u.id,
      u.email.toLowerCase(),
      hashPassword(u.password),
      u.name,
      u.role,
      u.tenantId,
      nowIso
    );
  }

  recordEvent(db, 'seed_initialized', null, null, 'Initial cluster seed data loaded');
}

function ensureTenantColumns(db) {
  const cols = new Set(
    db.prepare('PRAGMA table_info(tenants)').all().map((c) => c.name)
  );
  const additions = [
    ['branch_code', 'TEXT'],
    ['gstin', 'TEXT'],
    ['shift_hours', 'TEXT'],
    ['dispatch_bay', 'TEXT'],
    ['capabilities_json', 'TEXT'],
    ['max_daily_orders', 'INTEGER NOT NULL DEFAULT 15'],
    ['geo_lat', 'REAL'],
    ['geo_lng', 'REAL'],
  ];
  for (const [name, ddl] of additions) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE tenants ADD COLUMN ${name} ${ddl};`);
    }
  }
}

function backfillSeededTenantMetadata(db) {
  const update = db.prepare(`
    UPDATE tenants
    SET branch_code = COALESCE(branch_code, ?),
        gstin = COALESCE(gstin, ?),
        shift_hours = COALESCE(shift_hours, ?),
        dispatch_bay = COALESCE(dispatch_bay, ?),
        capabilities_json = COALESCE(capabilities_json, ?),
        max_daily_orders = COALESCE(max_daily_orders, ?),
        geo_lat = COALESCE(geo_lat, ?),
        geo_lng = COALESCE(geo_lng, ?)
    WHERE id = ?
  `);
  for (const n of SEED_NODES) {
    update.run(
      n.branchCode ?? null,
      n.gstin ?? null,
      n.shiftHours ?? null,
      n.dispatchBay ?? null,
      JSON.stringify(n.capabilities ?? []),
      n.maxDailyOrders ?? 15,
      n.geoLat ?? null,
      n.geoLng ?? null,
      n.id
    );
  }
}

function generateDistinctOtp(excludeOtp, seedHint = '') {
  if (seedHint) {
    let hash = 0;
    for (let i = 0; i < seedHint.length; i++) {
      hash = (hash * 31 + seedHint.charCodeAt(i)) % 9000;
    }
    const candidate = String(1000 + hash);
    if (candidate !== excludeOtp) return candidate;
  }
  let code = String(Math.floor(1000 + Math.random() * 9000));
  while (code === excludeOtp) {
    code = String(Math.floor(1000 + Math.random() * 9000));
  }
  return code;
}

function ensureDispatchColumns(db) {
  const cols = new Set(
    db.prepare('PRAGMA table_info(dispatches)').all().map((c) => c.name)
  );
  const additions = [
    ['buyer_user_id', 'TEXT'],
    ['buyer_name', 'TEXT'],
    ['delivery_otp', "TEXT NOT NULL DEFAULT '0000'"],
    ['pickup_code_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['pickup_verified_at', 'TEXT'],
    ['pickup_verified_by', 'TEXT'],
    ['delivery_code_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['delivery_verified_at', 'TEXT'],
    ['delivery_verified_by', 'TEXT'],
    ['delivered_at', 'TEXT'],
  ];
  for (const [name, ddl] of additions) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE dispatches ADD COLUMN ${name} ${ddl};`);
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS dispatch_events (
      id TEXT PRIMARY KEY,
      dispatch_id TEXT NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dispatch_events_dispatch ON dispatch_events(dispatch_id);
  `);
}

function backfillDispatchMetadata(db) {
  const nowIso = new Date().toISOString();
  const rows = db.prepare('SELECT * FROM dispatches').all();
  const tenantLookup = db.prepare('SELECT name FROM tenants WHERE id = ?');
  const eventCountStmt = db.prepare('SELECT COUNT(*) AS c FROM dispatch_events WHERE dispatch_id = ?');
  const insertEvent = db.prepare(`
    INSERT INTO dispatch_events (
      id, dispatch_id, event_type, actor_role, actor_name, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of rows) {
    let deliveryOtp = r.delivery_otp;
    if (!deliveryOtp || deliveryOtp === '0000' || deliveryOtp === r.gate_pass_otp) {
      deliveryOtp = generateDistinctOtp(r.gate_pass_otp, r.id);
    }
    let buyerName = r.buyer_name;
    if (!buyerName && r.requester_tenant_id) {
      const t = tenantLookup.get(r.requester_tenant_id);
      buyerName = t?.name || 'Buyer Plant';
    }
    if (!buyerName) buyerName = 'Cluster Buyer';

    const pickupVerified =
      r.pickup_code_verified ||
      r.status === 'runner_dispatched' ||
      r.status === 'delivered_line_restarted'
        ? 1
        : 0;
    const deliveryVerified =
      r.delivery_code_verified || r.status === 'delivered_line_restarted' ? 1 : 0;

    db.prepare(`
      UPDATE dispatches
      SET delivery_otp = ?,
          buyer_name = ?,
          pickup_code_verified = ?,
          pickup_verified_at = COALESCE(pickup_verified_at, ?),
          delivery_code_verified = ?,
          delivery_verified_at = COALESCE(delivery_verified_at, ?),
          delivered_at = COALESCE(delivered_at, ?)
      WHERE id = ?
    `).run(
      deliveryOtp,
      buyerName,
      pickupVerified,
      pickupVerified ? r.updated_at || nowIso : null,
      deliveryVerified,
      deliveryVerified ? r.updated_at || nowIso : null,
      r.status === 'delivered_line_restarted' ? r.updated_at || nowIso : null,
      r.id
    );

    const existingEvents = Number(eventCountStmt.get(r.id)?.c || 0);
    if (existingEvents === 0) {
      insertEvent.run(
        `dev-${r.id}-init`,
        r.id,
        'order_created',
        'buyer',
        buyerName,
        `Ordered ${r.quantity}× ${r.part_name} (${r.delivery_mode})`,
        r.updated_at || nowIso
      );
      if (pickupVerified) {
        insertEvent.run(
          `dev-${r.id}-pickup`,
          r.id,
          'pickup_code_verified',
          'seller',
          r.from_node_name,
          `Pickup code ${r.gate_pass_otp} verified`,
          r.updated_at || nowIso
        );
      }
      if (deliveryVerified) {
        insertEvent.run(
          `dev-${r.id}-delivery`,
          r.id,
          'delivery_code_verified',
          'buyer',
          buyerName,
          `Delivery code ${deliveryOtp} verified`,
          r.updated_at || nowIso
        );
      }
      if (r.status === 'delivered_line_restarted') {
        insertEvent.run(
          `dev-${r.id}-closed`,
          r.id,
          'delivered_closed',
          'system',
          'SparePulse',
          'Both codes verified — deal closed',
          r.updated_at || nowIso
        );
      }
    }
  }
}

function ensureSeeded(db) {
  ensureTenantColumns(db);
  ensureDispatchColumns(db);
  const row = db.prepare('SELECT COUNT(*) AS count FROM tenants').get();
  if (row && Number(row.count) > 0) {
    backfillSeededTenantMetadata(db);
    backfillDispatchMetadata(db);
    return;
  }
  runInTransaction(db, () => seedCoreData(db));
}

export function resetDatabaseToSeed(db) {
  return runInTransaction(db, () => {
    db.exec(`
      DELETE FROM pings;
      DELETE FROM dispatch_events;
      DELETE FROM dispatches;
      DELETE FROM listings;
      DELETE FROM audit_events;
      DELETE FROM tenants;
    `);
    seedCoreData(db);
    // Re-attach seeded demo users' tenant_id after tenants table rebuild
    const updateUserTenant = db.prepare('UPDATE users SET tenant_id = ? WHERE id = ?');
    for (const u of DEMO_USERS) {
      updateUserTenant.run(u.tenantId, u.id);
    }
    return recordEvent(db, 'demo_reset', null, null, 'Cluster reset to seed state');
  });
}

export function recordEvent(db, eventType, entityId, tenantId, summary) {
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      'INSERT INTO audit_events (event_type, entity_id, tenant_id, summary, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(eventType, entityId, tenantId, summary, nowIso);
  return {
    seq: Number(res.lastInsertRowid),
    eventType,
    entityId,
    tenantId,
    summary,
    createdAt: nowIso,
  };
}

export function mapNodeRow(r) {
  let capabilities = [];
  if (r.capabilities_json) {
    try {
      const parsed = JSON.parse(r.capabilities_json);
      if (Array.isArray(parsed)) capabilities = parsed.map(String);
    } catch {
      capabilities = [];
    }
  }
  const obj = {
    id: r.id,
    name: r.name,
    type: r.type,
    zone: r.zone,
    plot: r.plot,
    distanceKm: Number(r.distance_km),
    etaMinutes: Number(r.eta_minutes),
    phone: r.phone,
    contactPerson: r.contact_person,
    responseRatePct: Number(r.response_rate_pct),
    avgConfirmMins: Number(r.avg_confirm_mins),
    mapX: Number(r.map_x),
    mapY: Number(r.map_y),
    verifiedSince: r.verified_since,
    maxDailyOrders: Number(r.max_daily_orders ?? 15),
    capabilities,
  };
  if (r.branch_code) obj.branchCode = r.branch_code;
  if (r.gstin) obj.gstin = r.gstin;
  if (r.shift_hours) obj.shiftHours = r.shift_hours;
  if (r.dispatch_bay) obj.dispatchBay = r.dispatch_bay;
  if (r.geo_lat !== null && r.geo_lat !== undefined) obj.geoLat = Number(r.geo_lat);
  if (r.geo_lng !== null && r.geo_lng !== undefined) obj.geoLng = Number(r.geo_lng);
  return obj;
}

export function mapListingRow(r) {
  const obj = {
    id: r.id,
    nodeId: r.tenant_id,
    rawLabel: r.raw_label,
    partName: r.part_name,
    normalizedSku: r.normalized_sku,
    category: r.category,
    quantity: Number(r.quantity),
    isQtyApproximate: Boolean(r.is_qty_approximate),
    unit: r.unit,
    condition: r.condition,
    dataSource: r.data_source,
    lastUpdatedLabel: r.last_updated_label,
    hoursSinceConfirmed: Number(r.hours_since_confirmed),
    isHidden: Boolean(r.is_hidden),
    version: Number(r.version),
  };
  if (r.raw_sku) obj.rawSku = r.raw_sku;
  if (r.brand) obj.brand = r.brand;
  if (r.bin_location) obj.binLocation = r.bin_location;
  if (r.price_inr !== null && r.price_inr !== undefined) obj.priceInr = Number(r.price_inr);
  if (r.notes) obj.notes = r.notes;
  return obj;
}

export function mapPingRow(r) {
  const obj = {
    id: r.id,
    listingId: r.listing_id,
    requesterTenantId: r.requester_tenant_id ?? null,
    supplierTenantId: r.supplier_tenant_id,
    partName: r.part_name,
    sku: r.sku,
    nodeName: r.node_name,
    nodePhone: r.node_phone,
    requestedQty: Number(r.requested_qty),
    status: r.status,
    createdAt: r.created_at,
  };
  if (r.reply_note) obj.replyNote = r.reply_note;
  if (r.hold_expires_in_mins !== null && r.hold_expires_in_mins !== undefined) {
    obj.holdExpiresInMins = Number(r.hold_expires_in_mins);
  }
  return obj;
}

function mapPingMessageRow(r) {
  return {
    id: r.id,
    pingId: r.ping_id,
    senderTenantId: r.sender_tenant_id ?? null,
    senderUserId: r.sender_user_id,
    senderRole: r.sender_role,
    senderName: r.sender_name,
    ciphertext: r.ciphertext,
    iv: r.iv,
    alg: r.alg || 'AES-256-GCM',
    createdAt: r.created_at,
  };
}

function assertPingChatParticipant(db, user, pingId) {
  const ping = db.prepare('SELECT * FROM pings WHERE id = ?').get(pingId);
  if (!ping) {
    throw new HttpError(404, 'NOT_FOUND', 'Availability check not found.');
  }
  if (ping.status !== 'confirmed_held') {
    throw new HttpError(
      400,
      'CHAT_NOT_AVAILABLE',
      'Encrypted chat opens only after the seller confirms availability ("I have it").'
    );
  }
  if (user.role === 'admin') {
    throw new HttpError(
      403,
      'E2EE_ADMIN_BLOCKED',
      'This chat is end-to-end encrypted between the buyer and seller. Even the Cluster Admin cannot view or send messages.'
    );
  }
  const isBuyer = Boolean(user.tenantId && ping.requester_tenant_id === user.tenantId);
  const isSeller = Boolean(user.tenantId && ping.supplier_tenant_id === user.tenantId);
  if (!isBuyer && !isSeller) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Only the buyer and seller on this availability check can access this encrypted chat.'
    );
  }
  return { ping, senderRole: isSeller ? 'seller' : 'buyer' };
}

export function listPingMessages(db, user, pingId) {
  assertPingChatParticipant(db, user, pingId);
  const rows = db
    .prepare('SELECT * FROM ping_messages WHERE ping_id = ? ORDER BY rowid ASC')
    .all(pingId);
  return rows.map(mapPingMessageRow);
}

export function createPingMessage(db, user, pingId, { ciphertext, iv, alg = 'AES-256-GCM' }) {
  return runInTransaction(db, () => {
    const { ping, senderRole } = assertPingChatParticipant(db, user, pingId);
    const cleanCipher = String(ciphertext || '').trim();
    const cleanIv = String(iv || '').trim();
    if (!cleanCipher || !cleanIv) {
      throw new HttpError(400, 'BAD_REQUEST', 'Encrypted ciphertext and iv are required.');
    }
    if (cleanCipher.length > 16000 || cleanIv.length > 256) {
      throw new HttpError(400, 'BAD_REQUEST', 'Encrypted payload exceeds allowed size.');
    }
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = new Date().toISOString();
    const safeAlg = alg === 'AES-256-GCM' ? 'AES-256-GCM' : 'AES-256-GCM';

    db.prepare(`
      INSERT INTO ping_messages (
        id, ping_id, sender_tenant_id, sender_user_id, sender_role,
        sender_name, ciphertext, iv, alg, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      pingId,
      user.tenantId,
      user.id,
      senderRole,
      user.name || user.tenantName || (senderRole === 'seller' ? 'Seller' : 'Buyer'),
      cleanCipher,
      cleanIv,
      safeAlg,
      createdAt
    );

    const row = db.prepare('SELECT * FROM ping_messages WHERE id = ?').get(id);
    // Intentionally record NO message content in audit log
    const event = recordEvent(
      db,
      'ping_message_sent',
      pingId,
      ping.supplier_tenant_id,
      `Encrypted chat message sent on ${pingId}`
    );
    return { message: mapPingMessageRow(row), event };
  });
}

function mapDispatchEventRow(r) {
  return {
    id: r.id,
    dispatchId: r.dispatch_id,
    eventType: r.event_type,
    actorRole: r.actor_role,
    actorName: r.actor_name,
    note: r.note,
    createdAt: r.created_at,
  };
}

function recordDispatchEvent(db, dispatchId, eventType, actorRole, actorName, note, createdAt = new Date().toISOString()) {
  const id = `dev-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  db.prepare(`
    INSERT INTO dispatch_events (
      id, dispatch_id, event_type, actor_role, actor_name, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, dispatchId, eventType, actorRole, actorName, note, createdAt);
}

export function mapDispatchRow(r, history = []) {
  return {
    id: r.id,
    listingId: r.listing_id,
    buyerTenantId: r.requester_tenant_id || null,
    buyerUserId: r.buyer_user_id || null,
    buyerName: r.buyer_name || 'Buyer Plant',
    supplierTenantId: r.supplier_tenant_id,
    partName: r.part_name,
    sku: r.sku,
    fromNodeName: r.from_node_name,
    fromPlot: r.from_plot,
    distanceKm: Number(r.distance_km),
    etaMinutes: Number(r.eta_minutes),
    quantity: Number(r.quantity),
    deliveryMode: r.delivery_mode,
    gatePassOtp: r.gate_pass_otp,
    deliveryOtp: r.delivery_otp || generateDistinctOtp(r.gate_pass_otp, r.id),
    pickupCodeVerified: Boolean(r.pickup_code_verified),
    pickupVerifiedAt: r.pickup_verified_at || null,
    pickupVerifiedBy: r.pickup_verified_by || null,
    deliveryCodeVerified: Boolean(r.delivery_code_verified),
    deliveryVerifiedAt: r.delivery_verified_at || null,
    deliveryVerifiedBy: r.delivery_verified_by || null,
    deliveredAt: r.delivered_at || null,
    status: r.status,
    createdAt: r.created_at,
    estimatedDowntimeCostPerHrInr: Number(r.estimated_downtime_cost_per_hr_inr),
    hoursSaved: Number(r.hours_saved),
    history,
  };
}

function loadDispatchHistoryMap(db, dispatchIds) {
  const map = new Map();
  if (!dispatchIds.length) return map;
  const placeholders = dispatchIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT * FROM dispatch_events WHERE dispatch_id IN (${placeholders}) ORDER BY rowid ASC`
    )
    .all(...dispatchIds);
  for (const r of rows) {
    const arr = map.get(r.dispatch_id) || [];
    arr.push(mapDispatchEventRow(r));
    map.set(r.dispatch_id, arr);
  }
  return map;
}

export function mapUserRow(r) {
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    tenantId: r.tenant_id || null,
    tenantName: r.tenant_name || null,
  };
}

export function getPublicStats(db) {
  const nodes = Number(db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c);
  const listings = Number(db.prepare('SELECT COUNT(*) AS c FROM listings WHERE quantity > 0').get().c);
  const orders = Number(db.prepare('SELECT COUNT(*) AS c FROM dispatches').get().c);
  return { nodes, listings, orders };
}

export function listNodes(db) {
  return db
    .prepare('SELECT * FROM tenants ORDER BY distance_km ASC, name ASC')
    .all()
    .map(mapNodeRow);
}

export function listListings(db, filters = {}) {
  const clauses = [];
  const params = [];
  if (filters.inStock) {
    clauses.push('l.quantity > 0');
  }
  if (filters.nodeId) {
    clauses.push('l.tenant_id = ?');
    params.push(filters.nodeId);
  }
  if (filters.zone) {
    clauses.push('t.zone = ?');
    params.push(filters.zone);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT l.* FROM listings l JOIN tenants t ON t.id = l.tenant_id ${where} ORDER BY l.updated_at DESC, l.id ASC`)
    .all(...params);
  return rows.map(mapListingRow);
}

export function listPingsForUser(db, user) {
  const rows =
    user.role === 'admin'
      ? db.prepare('SELECT * FROM pings ORDER BY rowid DESC').all()
      : db
          .prepare(
            'SELECT * FROM pings WHERE supplier_tenant_id = ? OR requester_tenant_id = ? ORDER BY rowid DESC'
          )
          .all(user.tenantId, user.tenantId);
  return rows.map(mapPingRow);
}

export function listDispatchesForUser(db, user) {
  const rows =
    user.role === 'admin'
      ? db.prepare('SELECT * FROM dispatches ORDER BY rowid DESC').all()
      : db
          .prepare(
            'SELECT * FROM dispatches WHERE supplier_tenant_id = ? OR requester_tenant_id = ? OR buyer_user_id = ? ORDER BY rowid DESC'
          )
          .all(user.tenantId, user.tenantId, user.id);
  const historyMap = loadDispatchHistoryMap(
    db,
    rows.map((r) => r.id)
  );
  return rows.map((r) => mapDispatchRow(r, historyMap.get(r.id) || []));
}

export function getStateSnapshot(db, user) {
  const seqRow = db.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM audit_events').get();
  return {
    nodes: listNodes(db),
    listings: listListings(db),
    pings: listPingsForUser(db, user),
    dispatches: listDispatchesForUser(db, user),
    lastSeq: Number(seqRow?.seq || 0),
  };
}

export function findNearbyNodes(db, { lat, lng, radiusKm = 50 }) {
  const nodes = listNodes(db);
  return nodes
    .map((n) => {
      if (typeof n.geoLat === 'number' && typeof n.geoLng === 'number') {
        const km = haversineKm(lat, lng, n.geoLat, n.geoLng);
        return {
          ...n,
          distanceKm: km,
          etaMinutes: estimateEtaMinutes(km),
        };
      }
      return n;
    })
    .filter((n) => n.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function getClusterAnalytics(db) {
  const nodeCount = Number(db.prepare('SELECT COUNT(*) AS c FROM tenants').get().c);
  const capRow = db
    .prepare('SELECT COALESCE(SUM(max_daily_orders), 0) AS cap FROM tenants')
    .get();
  const listingTotals = db
    .prepare(`
      SELECT
        SUM(CASE WHEN quantity > 0 THEN 1 ELSE 0 END) AS in_stock_skus,
        SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_skus,
        COALESCE(SUM(quantity), 0) AS total_units,
        COALESCE(SUM(quantity * COALESCE(price_inr, 0)), 0) AS inventory_value_inr
      FROM listings
    `)
    .get();
  const dispatchTotals = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status != 'delivered_line_restarted' THEN 1 ELSE 0 END) AS active_dispatches,
        SUM(CASE WHEN status = 'delivered_line_restarted' THEN 1 ELSE 0 END) AS completed_dispatches,
        COALESCE(SUM(estimated_downtime_cost_per_hr_inr * hours_saved), 0) AS downtime_saved_inr
      FROM dispatches
    `)
    .get();
  const pendingPings = Number(
    db.prepare("SELECT COUNT(*) AS c FROM pings WHERE status = 'pending_reply'").get().c
  );

  const byZone = db
    .prepare(`
      SELECT
        t.zone AS zone,
        COUNT(DISTINCT t.id) AS nodes,
        COUNT(CASE WHEN l.quantity > 0 THEN 1 END) AS skus,
        COALESCE(SUM(l.quantity), 0) AS units,
        COALESCE(SUM(l.quantity * COALESCE(l.price_inr, 0)), 0) AS value_inr,
        ROUND(AVG(t.eta_minutes), 1) AS avg_eta_mins
      FROM tenants t
      LEFT JOIN listings l ON l.tenant_id = t.id
      GROUP BY t.zone
      ORDER BY value_inr DESC
    `)
    .all()
    .map((r) => ({
      zone: r.zone,
      nodes: Number(r.nodes),
      skus: Number(r.skus),
      units: Number(r.units),
      valueInr: Math.round(Number(r.value_inr)),
      avgEtaMins: Number(r.avg_eta_mins || 0),
    }));

  const byCategory = db
    .prepare(`
      SELECT
        category,
        COUNT(CASE WHEN quantity > 0 THEN 1 END) AS skus,
        COALESCE(SUM(quantity), 0) AS units,
        COALESCE(SUM(quantity * COALESCE(price_inr, 0)), 0) AS value_inr
      FROM listings
      GROUP BY category
      ORDER BY value_inr DESC, skus DESC
    `)
    .all()
    .map((r) => ({
      category: r.category,
      skus: Number(r.skus),
      units: Number(r.units),
      valueInr: Math.round(Number(r.value_inr)),
    }));

  const sourceRows = db
    .prepare(`
      SELECT data_source AS source, COUNT(*) AS skus
      FROM listings
      WHERE quantity > 0
      GROUP BY data_source
      ORDER BY skus DESC
    `)
    .all();
  const totalInStock = Number(listingTotals?.in_stock_skus || 0);
  const bySource = sourceRows.map((r) => ({
    source: r.source,
    skus: Number(r.skus),
    pct: totalInStock > 0 ? Math.round((Number(r.skus) / totalInStock) * 100) : 0,
  }));

  const topNodes = db
    .prepare(`
      SELECT
        t.id AS node_id,
        t.name AS name,
        COALESCE(t.branch_code, '') AS branch_code,
        t.zone AS zone,
        t.type AS type,
        t.response_rate_pct AS response_rate_pct,
        COALESCE(t.shift_hours, '09:00–19:00') AS shift_hours,
        COUNT(CASE WHEN l.quantity > 0 THEN 1 END) AS skus,
        COALESCE(SUM(l.quantity), 0) AS units,
        COALESCE(SUM(l.quantity * COALESCE(l.price_inr, 0)), 0) AS value_inr
      FROM tenants t
      LEFT JOIN listings l ON l.tenant_id = t.id
      GROUP BY t.id
      ORDER BY value_inr DESC, skus DESC
      LIMIT 12
    `)
    .all()
    .map((r) => ({
      nodeId: r.node_id,
      name: r.name,
      branchCode: r.branch_code || r.node_id.slice(0, 8).toUpperCase(),
      zone: r.zone,
      type: r.type,
      skus: Number(r.skus),
      units: Number(r.units),
      valueInr: Math.round(Number(r.value_inr)),
      responseRatePct: Number(r.response_rate_pct),
      shiftHours: r.shift_hours,
    }));

  return {
    totals: {
      nodes: nodeCount,
      inStockSkus: totalInStock,
      outOfStockSkus: Number(listingTotals?.out_of_stock_skus || 0),
      totalUnits: Number(listingTotals?.total_units || 0),
      inventoryValueInr: Math.round(Number(listingTotals?.inventory_value_inr || 0)),
      activeDispatches: Number(dispatchTotals?.active_dispatches || 0),
      completedDispatches: Number(dispatchTotals?.completed_dispatches || 0),
      pendingPings,
      downtimeSavedInr: Math.round(Number(dispatchTotals?.downtime_saved_inr || 0)),
      totalDailyCapacity: Number(capRow?.cap || 0),
    },
    byZone,
    byCategory,
    bySource,
    topNodes,
  };
}

export function createNode(db, input) {
  const nowIso = new Date().toISOString();
  const id = input.id || `node-custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const zonePrefix =
    input.zone === 'MIHAN SEZ' ? 'MIH' : input.zone === 'Butibori MIDC' ? 'BTB' : 'HNG';
  const branchCode =
    input.branchCode || `${zonePrefix}-${Math.floor(100 + Math.random() * 899)}`;
  db.prepare(`
    INSERT INTO tenants (
      id, name, type, zone, plot, branch_code, gstin, shift_hours, dispatch_bay,
      capabilities_json, max_daily_orders, geo_lat, geo_lng,
      distance_km, eta_minutes, phone, contact_person,
      response_rate_pct, avg_confirm_mins, map_x, map_y, verified_since, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.name,
    input.type,
    input.zone,
    input.plot,
    branchCode,
    input.gstin ?? null,
    input.shiftHours ?? '09:00–19:00',
    input.dispatchBay ?? 'Main Store Gate',
    JSON.stringify(Array.isArray(input.capabilities) ? input.capabilities : []),
    Number(input.maxDailyOrders ?? 15),
    input.geoLat ?? null,
    input.geoLng ?? null,
    input.distanceKm,
    input.etaMinutes,
    input.phone,
    input.contactPerson,
    input.responseRatePct ?? 95,
    input.avgConfirmMins ?? 5,
    input.mapX,
    input.mapY,
    input.verifiedSince || 'Newly Joined',
    nowIso
  );
  const row = db.prepare('SELECT * FROM tenants WHERE id = ?').get(id);
  const event = recordEvent(db, 'node_created', id, id, `Added node ${input.name}`);
  return { node: mapNodeRow(row), event };
}

export function bulkPublishListings(db, user, { listings, newNode }) {
  return runInTransaction(db, () => {
    let createdNode = null;
    if (newNode) {
      if (user.role !== 'admin') {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'Only cluster admins can register additional tenant stores while logged in. Register a separate account or add to your own store.'
        );
      }
      createdNode = createNode(db, newNode).node;
    }

    const nowIso = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO listings (
        id, tenant_id, raw_label, part_name, normalized_sku, raw_sku, brand, category,
        quantity, is_qty_approximate, unit, condition, bin_location, price_inr,
        data_source, last_updated_label, hours_since_confirmed, notes, version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const savedListings = [];
    for (let i = 0; i < listings.length; i++) {
      const item = listings[i];
      const targetTenantId = createdNode ? createdNode.id : item.nodeId || user.tenantId;
      if (!targetTenantId) {
        throw new HttpError(400, 'BAD_REQUEST', 'Missing target store/tenant for listing.');
      }
      if (user.role !== 'admin' && targetTenantId !== user.tenantId) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'Tenant isolation: you can only publish inventory for your own factory or shop.'
        );
      }
      const tenantExists = db.prepare('SELECT id FROM tenants WHERE id = ?').get(targetTenantId);
      if (!tenantExists) {
        throw new HttpError(404, 'NOT_FOUND', `Store "${targetTenantId}" not found.`);
      }
      const id = `ingested-${Date.now()}-${Math.floor(Math.random() * 10000)}-${i}`;
      insertStmt.run(
        id,
        targetTenantId,
        String(item.rawLabel || item.partName).slice(0, 300),
        String(item.partName).slice(0, 200),
        String(item.normalizedSku || `CUST-${Date.now() % 1000}-${i}`).slice(0, 80),
        item.rawSku ? String(item.rawSku).slice(0, 80) : null,
        item.brand ? String(item.brand).slice(0, 80) : null,
        item.category || 'Other',
        Math.max(0, Math.floor(Number(item.quantity) || 1)),
        item.isQtyApproximate ? 1 : 0,
        item.unit || 'pcs',
        item.condition || 'Surplus Unused',
        item.binLocation ? String(item.binLocation).slice(0, 120) : 'General Store',
        item.priceInr !== undefined && item.priceInr !== null ? Number(item.priceInr) : null,
        item.dataSource || 'whatsapp_note',
        item.lastUpdatedLabel || 'Just added',
        Number(item.hoursSinceConfirmed ?? 0.1),
        item.notes ? String(item.notes).slice(0, 400) : null,
        nowIso,
        nowIso
      );
      const inserted = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
      savedListings.push(mapListingRow(inserted));
    }

    const event = recordEvent(
      db,
      'listings_published',
      createdNode?.id || savedListings[0]?.id || null,
      createdNode?.id || savedListings[0]?.nodeId || user.tenantId,
      `Published ${savedListings.length} listing(s)`
    );

    return { node: createdNode, listings: savedListings, event };
  });
}

export function updateListingWithVersionCheck(db, user, listingId, patch) {
  return runInTransaction(db, () => {
    const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
    if (!existing) {
      throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
    }
    if (user.role !== 'admin' && existing.tenant_id !== user.tenantId) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Tenant isolation: you can only modify your own store inventory.'
      );
    }
    if (patch.expectedVersion !== undefined && Number(patch.expectedVersion) !== Number(existing.version)) {
      throw new HttpError(
        409,
        'VERSION_CONFLICT',
        'This listing was updated by another session. Refresh and retry.',
        { latest: mapListingRow(existing) }
      );
    }

    const nextQty =
      patch.quantity !== undefined ? Math.max(0, Math.floor(Number(patch.quantity))) : existing.quantity;
    const nextPrice =
      patch.priceInr !== undefined ? (patch.priceInr === null ? null : Number(patch.priceInr)) : existing.price_inr;
    const nextCondition = patch.condition ?? existing.condition;
    const nextBin = patch.binLocation !== undefined ? patch.binLocation : existing.bin_location;
    const nextHidden =
      patch.isHidden !== undefined ? (patch.isHidden ? 1 : 0) : existing.is_hidden;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE listings
      SET quantity = ?, price_inr = ?, condition = ?, bin_location = ?, is_hidden = ?,
          last_updated_label = 'Updated just now', hours_since_confirmed = 0,
          version = version + 1, updated_at = ?
      WHERE id = ?
    `).run(nextQty, nextPrice, nextCondition, nextBin, nextHidden, nowIso, listingId);

    const updated = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
    const event = recordEvent(
      db,
      'listing_updated',
      listingId,
      existing.tenant_id,
      `Updated ${updated.part_name} (v${updated.version})`
    );
    return { listing: mapListingRow(updated), event };
  });
}

export function updateUserPrivacyMode(db, userId, privacyMode) {
  const nextVal = privacyMode ? 1 : 0;
  db.prepare('UPDATE users SET privacy_mode = ? WHERE id = ?').run(nextVal, userId);
  return { privacyMode: Boolean(nextVal) };
}

export function saveGuestBuyerLead(db, { name, phone, factoryName, email }) {
  const id = `gb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO guest_buyers (id, name, phone, factory_name, email, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, name || 'Guest Buyer', phone || '', factoryName || '', email || '', createdAt);
  return { id, name, phone, factoryName, email, createdAt };
}

export function listGuestBuyerLeads(db) {
  return db
    .prepare(
      'SELECT id, name, phone, factory_name AS factoryName, email, created_at AS createdAt FROM guest_buyers ORDER BY created_at DESC LIMIT 100'
    )
    .all();
}

export function createPing(db, user, { listingId, requestedQty = 1, lang = 'en' }) {
  return runInTransaction(db, () => {
    const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
    if (!listing) {
      throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
    }
    const node = db.prepare('SELECT * FROM tenants WHERE id = ?').get(listing.tenant_id);
    if (!node) {
      throw new HttpError(404, 'NOT_FOUND', 'Supplier store not found.');
    }
    const id = `ping-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const createdLabel = lang === 'mr' ? 'आत्ताच' : 'Just now';

    db.prepare(`
      INSERT INTO pings (
        id, listing_id, requester_tenant_id, supplier_tenant_id, part_name, sku,
        node_name, node_phone, requested_qty, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_reply', ?, ?)
    `).run(
      id,
      listing.id,
      user.tenantId,
      node.id,
      listing.part_name,
      listing.normalized_sku || listing.raw_sku || 'TEXT-MATCH',
      node.name,
      node.phone,
      Math.max(1, Math.floor(Number(requestedQty) || 1)),
      createdLabel,
      nowIso
    );

    const row = db.prepare('SELECT * FROM pings WHERE id = ?').get(id);
    const event = recordEvent(
      db,
      'ping_created',
      id,
      node.id,
      `Availability check sent to ${node.name} for ${listing.part_name}`
    );
    return { ping: mapPingRow(row), node: mapNodeRow(node), event };
  });
}

export function respondToPing(db, user, pingId, { confirmed, lang = 'en' }) {
  return runInTransaction(db, () => {
    const ping = db.prepare('SELECT * FROM pings WHERE id = ?').get(pingId);
    if (!ping) {
      throw new HttpError(404, 'NOT_FOUND', 'Availability check not found.');
    }
    if (user.role !== 'admin' && ping.supplier_tenant_id !== user.tenantId) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only the supplying store or a cluster admin can reply to this availability check.'
      );
    }
    const nowIso = new Date().toISOString();
    const status = confirmed ? 'confirmed_held' : 'out_of_stock';
    const holdMins = confirmed ? 45 : null;
    const replyNote = confirmed
      ? lang === 'mr'
        ? 'शेल्फवर तपासले — ४५ मिनिटांसाठी काउंटरवर बाजूला ठेवले आहे.'
        : 'Checked on shelf — keeping it aside at the counter for 45 mins.'
      : lang === 'mr'
        ? 'माफ करा, आत्ताच संपले — स्टॉक नाही म्हणून नोंदवले.'
        : 'Sorry, just finished — marked out of stock.';

    db.prepare(`
      UPDATE pings SET status = ?, reply_note = ?, hold_expires_in_mins = ?, updated_at = ?
      WHERE id = ?
    `).run(status, replyNote, holdMins, nowIso, pingId);

    if (confirmed) {
      db.prepare(`
        UPDATE listings
        SET data_source = 'live_verified', is_qty_approximate = 0,
            last_updated_label = ?, hours_since_confirmed = 0,
            version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(lang === 'mr' ? 'आत्ताच तपासलेले' : 'Checked just now', nowIso, ping.listing_id);
    } else {
      db.prepare(`
        UPDATE listings
        SET quantity = 0, last_updated_label = ?, hours_since_confirmed = 0,
            version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(lang === 'mr' ? 'स्टॉक संपला' : 'Out of stock', nowIso, ping.listing_id);
    }

    const updatedPing = db.prepare('SELECT * FROM pings WHERE id = ?').get(pingId);
    const updatedListing = db.prepare('SELECT * FROM listings WHERE id = ?').get(ping.listing_id);
    const event = recordEvent(
      db,
      'ping_responded',
      pingId,
      ping.supplier_tenant_id,
      `Ping ${status} for ${ping.part_name}`
    );
    return {
      ping: mapPingRow(updatedPing),
      listing: updatedListing ? mapListingRow(updatedListing) : null,
      event,
    };
  });
}

export function createDispatchOrder(
  db,
  user,
  { listingId, quantity, deliveryMode, downtimeCostPerHr, lang = 'en' }
) {
  return runInTransaction(db, () => {
    const qty = Math.floor(Number(quantity) || 0);
    if (qty < 1) {
      throw new HttpError(400, 'BAD_REQUEST', 'Quantity must be at least 1.');
    }

    const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
    if (!listing) {
      throw new HttpError(404, 'NOT_FOUND', 'Listing not found.');
    }
    const node = db.prepare('SELECT * FROM tenants WHERE id = ?').get(listing.tenant_id);
    if (!node) {
      throw new HttpError(404, 'NOT_FOUND', 'Supplier store not found.');
    }

    const nowIso = new Date().toISOString();
    // Atomic stock check & decrement prevents concurrent overselling
    const updateRes = db
      .prepare(`
        UPDATE listings
        SET quantity = quantity - ?, version = version + 1, updated_at = ?
        WHERE id = ? AND quantity >= ?
      `)
      .run(qty, nowIso, listing.id, qty);

    if (updateRes.changes === 0) {
      throw new HttpError(
        409,
        'INSUFFICIENT_STOCK',
        `Only ${listing.quantity} unit(s) left in stock for ${listing.part_name}.`,
        { available: Number(listing.quantity) }
      );
    }

    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const deliveryOtp = generateDistinctOtp(otp);
    const buyerName = user.tenantName || user.name || 'Buyer Plant';
    const etaOffset =
      deliveryMode === 'Hyperlocal Porter Van'
        ? 6
        : deliveryMode === 'Dealer Express'
          ? 4
          : 0;
    const id = `DSP-${Math.floor(5000 + Math.random() * 4999)}`;
    const createdLabel = lang === 'mr' ? 'आत्ताच' : 'Just now';

    db.prepare(`
      INSERT INTO dispatches (
        id, listing_id, requester_tenant_id, buyer_user_id, buyer_name, supplier_tenant_id,
        part_name, sku, from_node_name, from_plot, distance_km, eta_minutes, quantity,
        delivery_mode, gate_pass_otp, delivery_otp,
        pickup_code_verified, delivery_code_verified,
        status, estimated_downtime_cost_per_hr_inr, hours_saved,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'confirmed_on_shelf', ?, 16, ?, ?)
    `).run(
      id,
      listing.id,
      user.tenantId,
      user.id,
      buyerName,
      node.id,
      listing.part_name,
      listing.normalized_sku || 'CUSTOM',
      node.name,
      node.plot,
      node.distance_km,
      Number(node.eta_minutes) + etaOffset,
      qty,
      deliveryMode,
      otp,
      deliveryOtp,
      Math.max(0, Number(downtimeCostPerHr) || 40000),
      createdLabel,
      nowIso
    );

    recordDispatchEvent(
      db,
      id,
      'order_created',
      user.role === 'admin' ? 'admin' : 'buyer',
      buyerName,
      `Ordered ${qty}× ${listing.part_name} (${deliveryMode})`,
      nowIso
    );

    const dispatchRow = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(id);
    const updatedListingRow = db.prepare('SELECT * FROM listings WHERE id = ?').get(listing.id);
    const historyMap = loadDispatchHistoryMap(db, [id]);
    const event = recordEvent(
      db,
      'dispatch_created',
      id,
      node.id,
      `Dispatch ${id} reserved ${qty}x ${listing.part_name}`
    );

    return {
      dispatch: mapDispatchRow(dispatchRow, historyMap.get(id) || []),
      listing: mapListingRow(updatedListingRow),
      event,
    };
  });
}

export function verifyDispatchCode(db, user, dispatchId, { codeType, code }) {
  return runInTransaction(db, () => {
    const existing = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(dispatchId);
    if (!existing) {
      throw new HttpError(404, 'NOT_FOUND', 'Dispatch order not found.');
    }
    if (codeType !== 'pickup' && codeType !== 'delivery') {
      throw new HttpError(400, 'BAD_REQUEST', 'codeType must be "pickup" or "delivery".');
    }

    const cleanCode = String(code || '').trim();
    if (!/^\d{4}$/.test(cleanCode)) {
      throw new HttpError(400, 'INVALID_CODE_FORMAT', 'Please enter a valid 4-digit code.');
    }

    const isSeller = Boolean(user.tenantId && existing.supplier_tenant_id === user.tenantId);
    const isBuyer = Boolean(
      (user.tenantId && existing.requester_tenant_id === user.tenantId) ||
        (existing.buyer_user_id && existing.buyer_user_id === user.id)
    );
    const isAdmin = user.role === 'admin';

    if (codeType === 'pickup' && !isSeller && !isAdmin) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only the Seller (or Cluster Admin) can verify the Pickup Code.'
      );
    }
    if (codeType === 'delivery' && !isBuyer && !isAdmin) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only the Buyer (or Cluster Admin) can verify the Delivery Code.'
      );
    }

    const expected = codeType === 'pickup' ? existing.gate_pass_otp : existing.delivery_otp;
    if (cleanCode !== expected) {
      throw new HttpError(
        400,
        codeType === 'pickup' ? 'INVALID_PICKUP_CODE' : 'INVALID_DELIVERY_CODE',
        codeType === 'pickup'
          ? 'Incorrect 4-digit Pickup Code. Ask the buyer/runner for the pickup code.'
          : 'Incorrect 4-digit Delivery Code. Ask the buyer to confirm their delivery code.'
      );
    }

    const nowIso = new Date().toISOString();
    const actorRole = isAdmin ? 'admin' : codeType === 'pickup' ? 'seller' : 'buyer';
    const actorName = user.tenantName || user.name || actorRole;

    if (codeType === 'pickup') {
      db.prepare(`
        UPDATE dispatches
        SET pickup_code_verified = 1,
            pickup_verified_at = ?,
            pickup_verified_by = ?,
            updated_at = ?
        WHERE id = ?
      `).run(nowIso, actorName, nowIso, dispatchId);
      recordDispatchEvent(
        db,
        dispatchId,
        'pickup_code_verified',
        actorRole,
        actorName,
        `Pickup code ${cleanCode} verified at seller counter`,
        nowIso
      );
    } else {
      db.prepare(`
        UPDATE dispatches
        SET delivery_code_verified = 1,
            delivery_verified_at = ?,
            delivery_verified_by = ?,
            updated_at = ?
        WHERE id = ?
      `).run(nowIso, actorName, nowIso, dispatchId);
      recordDispatchEvent(
        db,
        dispatchId,
        'delivery_code_verified',
        actorRole,
        actorName,
        `Delivery code ${cleanCode} verified at buyer gate`,
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(dispatchId);
    const historyMap = loadDispatchHistoryMap(db, [dispatchId]);
    const event = recordEvent(
      db,
      codeType === 'pickup' ? 'dispatch_pickup_verified' : 'dispatch_delivery_verified',
      dispatchId,
      codeType === 'pickup' ? existing.supplier_tenant_id : existing.requester_tenant_id,
      `Dispatch ${dispatchId} ${codeType} code verified by ${actorName}`
    );

    return { dispatch: mapDispatchRow(updated, historyMap.get(dispatchId) || []), event };
  });
}

export function advanceDispatchOrder(db, user, dispatchId) {
  return runInTransaction(db, () => {
    const existing = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(dispatchId);
    if (!existing) {
      throw new HttpError(404, 'NOT_FOUND', 'Dispatch order not found.');
    }
    const isParty =
      existing.supplier_tenant_id === user.tenantId ||
      existing.requester_tenant_id === user.tenantId ||
      (existing.buyer_user_id && existing.buyer_user_id === user.id);
    if (user.role !== 'admin' && !isParty) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only the buyer, supplier, or a cluster admin can advance this dispatch.'
      );
    }
    const idx = DISPATCH_SEQUENCE.indexOf(existing.status);
    if (idx === -1 || idx >= DISPATCH_SEQUENCE.length - 1) {
      const historyMap = loadDispatchHistoryMap(db, [dispatchId]);
      return { dispatch: mapDispatchRow(existing, historyMap.get(dispatchId) || []), event: null };
    }
    const nextStatus = DISPATCH_SEQUENCE[idx + 1];

    // Enforce dual 4-digit code gate before closing delivery
    if (nextStatus === 'delivered_line_restarted') {
      const pickupOk = Boolean(existing.pickup_code_verified);
      const deliveryOk = Boolean(existing.delivery_code_verified);
      if (!pickupOk || !deliveryOk) {
        const missing = [
          !pickupOk ? 'Pickup Code (Seller)' : null,
          !deliveryOk ? 'Delivery Code (Buyer)' : null,
        ].filter(Boolean);
        throw new HttpError(
          400,
          'BOTH_CODES_REQUIRED',
          `Cannot mark delivered until both 4-digit codes are verified. Missing: ${missing.join(' & ')}.`,
          { pickupCodeVerified: pickupOk, deliveryCodeVerified: deliveryOk }
        );
      }
    }

    const nowIso = new Date().toISOString();
    const actorRole =
      user.role === 'admin'
        ? 'admin'
        : existing.supplier_tenant_id === user.tenantId
          ? 'seller'
          : 'buyer';
    const actorName = user.tenantName || user.name || actorRole;

    db.prepare(`
      UPDATE dispatches
      SET status = ?,
          delivered_at = CASE WHEN ? = 'delivered_line_restarted' THEN ? ELSE delivered_at END,
          updated_at = ?
      WHERE id = ?
    `).run(nextStatus, nextStatus, nowIso, nowIso, dispatchId);

    recordDispatchEvent(
      db,
      dispatchId,
      nextStatus === 'delivered_line_restarted' ? 'delivered_closed' : 'status_changed',
      actorRole,
      actorName,
      nextStatus === 'delivered_line_restarted'
        ? 'Both pickup and delivery codes verified — deal closed & delivered'
        : `Status moved to ${nextStatus}`,
      nowIso
    );

    const updated = db.prepare('SELECT * FROM dispatches WHERE id = ?').get(dispatchId);
    const historyMap = loadDispatchHistoryMap(db, [dispatchId]);
    const event = recordEvent(
      db,
      'dispatch_advanced',
      dispatchId,
      existing.supplier_tenant_id,
      `Dispatch ${dispatchId} -> ${nextStatus}`
    );
    return { dispatch: mapDispatchRow(updated, historyMap.get(dispatchId) || []), event };
  });
}
