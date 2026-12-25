import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clearSessionCookie,
  extractRequestToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  makeSessionCookie,
  SESSION_TTL_MS,
  verifyPassword,
} from './auth.mjs';
import {
  advanceDispatchOrder,
  bulkPublishListings,
  createDispatchOrder,
  createNode,
  createPing,
  createPingMessage,
  DEMO_USERS,
  findNearbyNodes,
  getClusterAnalytics,
  getPublicStats,
  getStateSnapshot,
  HttpError,
  listDispatchesForUser,
  listListings,
  listNodes,
  listPingMessages,
  listPingsForUser,
  mapUserRow,
  openDatabase,
  resetDatabaseToSeed,
  respondToPing,
  updateListingWithVersionCheck,
  updateUserPrivacyMode,
  saveGuestBuyerLead,
  listGuestBuyerLeads,
  verifyDispatchCode,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function isSecureRequest(req) {
  return (
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.socket && req.socket.encrypted)
  );
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function applyCors(req, res) {
  const allowedOrigin = process.env.CORS_ORIGIN;
  const origin = req.headers.origin;
  if (allowedOrigin && origin && (allowedOrigin === '*' || origin === allowedOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  }
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 1 MB limit.');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
}

function resolveSessionUser(db, req) {
  const token = extractRequestToken(req);
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const row = db
    .prepare(`
      SELECT u.id, u.email, u.name, u.role, u.tenant_id, t.name AS tenant_name, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN tenants t ON t.id = u.tenant_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash);
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return { user: mapUserRow(row), tokenHash };
}

function requireAuth(db, req) {
  const session = resolveSessionUser(db, req);
  if (!session) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in.');
  }
  return session;
}

function createSession(db, userId) {
  const { token, tokenHash } = generateSessionToken();
  const now = Date.now();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, new Date(now).toISOString(), now + SESSION_TTL_MS);
  return token;
}

function serveStaticFile(res, urlPathname) {
  if (!fs.existsSync(DIST_DIR)) return false;
  let safePath = path.normalize(decodeURIComponent(urlPathname)).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  let filePath = path.join(DIST_DIR, safePath);
  if (!filePath.startsWith(DIST_DIR)) return false;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback
    filePath = path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(filePath)) return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

export function createSparePulseServer(options = {}) {
  const db = options.db || openDatabase(options.dbPath);
  const sseClients = new Set();

  function broadcastEvent(event) {
    if (!event) return;
    const payload = `event: state_changed\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  // Keep SSE connections alive behind proxies
  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': keepalive\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  heartbeat.unref?.();

  const server = http.createServer(async (req, res) => {
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      // --- Public Health & Network Summary ---
      if (method === 'GET' && pathname === '/api/health') {
        const wal = db.prepare('PRAGMA journal_mode').get();
        return sendJson(res, 200, {
          status: 'ok',
          service: 'sparepulse-api',
          dbMode: wal?.journal_mode || 'unknown',
          timestamp: new Date().toISOString(),
        });
      }

      if (method === 'GET' && pathname === '/api/public/stats') {
        return sendJson(res, 200, {
          ...getPublicStats(db),
          demoAccounts: DEMO_USERS.map((u) => ({
            email: u.email,
            name: u.name,
            role: u.role,
            tenantId: u.tenantId,
            passwordHint:
              u.role === 'admin'
                ? process.env.SPAREPULSE_ADMIN_PASSWORD
                  ? '(env configured)'
                  : 'admin1234'
                : process.env.SPAREPULSE_DEMO_PASSWORD
                  ? '(env configured)'
                  : 'demo1234',
          })),
        });
      }

      // --- Authentication ---
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !password) {
          throw new HttpError(400, 'BAD_REQUEST', 'Email and password are required.');
        }
        const row = db
          .prepare(`
            SELECT u.*, t.name AS tenant_name
            FROM users u
            LEFT JOIN tenants t ON t.id = u.tenant_id
            WHERE u.email = ?
          `)
          .get(email);
        if (!row || !verifyPassword(password, row.password_hash)) {
          throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        const token = createSession(db, row.id);
        return sendJson(
          res,
          200,
          { user: mapUserRow(row), token },
          {
            'Set-Cookie': makeSessionCookie(
              token,
              SESSION_TTL_MS / 1000,
              isSecureRequest(req)
            ),
          }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const name = String(body.name || '').trim();
        const storeName = String(body.storeName || '').trim();
        const storeType = body.storeType || 'Factory Store';
        const storeZone = body.storeZone || 'Hingna MIDC';
        const storePlot = String(body.storePlot || storeZone).trim();
        const storePhone = String(body.storePhone || '+91 98230 00000').trim();

        if (!email || !email.includes('@')) {
          throw new HttpError(400, 'BAD_REQUEST', 'A valid email address is required.');
        }
        if (password.length < 6) {
          throw new HttpError(400, 'BAD_REQUEST', 'Password must be at least 6 characters.');
        }
        if (!name || !storeName) {
          throw new HttpError(
            400,
            'BAD_REQUEST',
            'Your name and factory/shop name are required.'
          );
        }

        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
          throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
        }

        const zoneMeta = {
          'Hingna MIDC': { distanceKm: 2.5, etaMinutes: 16, mapX: 295, mapY: 205, geoLat: 21.1072, geoLng: 78.9914 },
          'MIHAN SEZ': { distanceKm: 9.0, etaMinutes: 30, mapX: 675, mapY: 245, geoLat: 21.0501, geoLng: 79.0512 },
          'Butibori MIDC': { distanceKm: 19.0, etaMinutes: 45, mapX: 805, mapY: 430, geoLat: 20.9488, geoLng: 79.0156 },
        }[storeZone] || { distanceKm: 3.0, etaMinutes: 18, mapX: 300, mapY: 260, geoLat: 21.105, geoLng: 78.99 };

        const nowIso = new Date().toISOString();
        const { node, event } = createNode(db, {
          name: storeName,
          type: storeType,
          zone: storeZone,
          plot: storePlot,
          gstin: body.gstin ? String(body.gstin).trim() : undefined,
          shiftHours: body.shiftHours ? String(body.shiftHours).trim() : '09:00–19:00',
          dispatchBay: body.dispatchBay ? String(body.dispatchBay).trim() : 'Main Store Gate',
          geoLat: zoneMeta.geoLat + (Math.random() - 0.5) * 0.015,
          geoLng: zoneMeta.geoLng + (Math.random() - 0.5) * 0.015,
          distanceKm: zoneMeta.distanceKm,
          etaMinutes: zoneMeta.etaMinutes,
          phone: storePhone,
          contactPerson: name,
          mapX: zoneMeta.mapX + Math.floor(Math.random() * 60 - 30),
          mapY: zoneMeta.mapY + Math.floor(Math.random() * 40 - 20),
          verifiedSince: 'Newly Registered',
        });

        const userId = `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        db.prepare(`
          INSERT INTO users (id, email, password_hash, name, role, tenant_id, created_at)
          VALUES (?, ?, ?, ?, 'member', ?, ?)
        `).run(userId, email, hashPassword(password), name, node.id, nowIso);

        const userRow = db
          .prepare(`
            SELECT u.*, t.name AS tenant_name
            FROM users u
            LEFT JOIN tenants t ON t.id = u.tenant_id
            WHERE u.id = ?
          `)
          .get(userId);
        const token = createSession(db, userId);
        broadcastEvent(event);

        return sendJson(
          res,
          201,
          { user: mapUserRow(userRow), token, node },
          {
            'Set-Cookie': makeSessionCookie(
              token,
              SESSION_TTL_MS / 1000,
              isSecureRequest(req)
            ),
          }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const session = resolveSessionUser(db, req);
        if (session) {
          db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(session.tokenHash);
        }
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': clearSessionCookie(isSecureRequest(req)) }
        );
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const { user } = requireAuth(db, req);
        const row = db.prepare('SELECT privacy_mode FROM users WHERE id = ?').get(user.id);
        return sendJson(res, 200, {
          user: { ...user, privacyMode: Boolean(row?.privacy_mode) },
        });
      }

      if (method === 'GET' && pathname === '/api/public/catalog') {
        return sendJson(res, 200, {
          nodes: listNodes(db),
          listings: listListings(db, {}),
        });
      }

      if (method === 'POST' && pathname === '/api/public/buyer-lead') {
        const body = await readJsonBody(req);
        const lead = saveGuestBuyerLead(db, {
          name: body.name,
          phone: body.phone,
          factoryName: body.factoryName,
          email: body.email,
        });
        return sendJson(res, 201, { lead });
      }

      if (method === 'GET' && pathname === '/api/admin/buyer-leads') {
        const { user } = requireAuth(db, req);
        if (user.role !== 'admin') {
          throw new HttpError(403, 'FORBIDDEN', 'Admin access required.');
        }
        return sendJson(res, 200, { leads: listGuestBuyerLeads(db) });
      }

      if (method === 'PATCH' && pathname === '/api/auth/privacy') {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        const result = updateUserPrivacyMode(db, user.id, Boolean(body.privacyMode));
        return sendJson(res, 200, result);
      }

      // --- Real-time SSE Synchronization ---
      if (method === 'GET' && pathname === '/api/events') {
        requireAuth(db, req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      // --- Full Sync Snapshot ---
      if (method === 'GET' && pathname === '/api/state') {
        const { user } = requireAuth(db, req);
        return sendJson(res, 200, getStateSnapshot(db, user));
      }

      // --- Nodes (Tenants) ---
      if (method === 'GET' && pathname === '/api/nodes') {
        requireAuth(db, req);
        return sendJson(res, 200, { nodes: listNodes(db) });
      }

      if (method === 'GET' && pathname === '/api/nodes/nearby') {
        requireAuth(db, req);
        const lat = Number(url.searchParams.get('lat'));
        const lng = Number(url.searchParams.get('lng'));
        const radiusKm = Number(url.searchParams.get('radiusKm') || 50);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          throw new HttpError(
            400,
            'BAD_REQUEST',
            'Valid numeric lat and lng query parameters are required.'
          );
        }
        return sendJson(res, 200, {
          origin: { lat, lng, radiusKm },
          nodes: findNearbyNodes(db, { lat, lng, radiusKm }),
        });
      }

      // --- Cluster-wide Analytics Aggregations (Admin only) ---
      if (method === 'GET' && pathname === '/api/analytics') {
        const { user } = requireAuth(db, req);
        if (user.role !== 'admin') {
          throw new HttpError(
            403,
            'FORBIDDEN',
            'Cluster Analytics is restricted to the main Cluster Admin account.'
          );
        }
        return sendJson(res, 200, getClusterAnalytics(db));
      }

      if (method === 'POST' && pathname === '/api/nodes') {
        const { user } = requireAuth(db, req);
        if (user.role !== 'admin') {
          throw new HttpError(403, 'FORBIDDEN', 'Only cluster admins can create tenant nodes directly.');
        }
        const body = await readJsonBody(req);
        if (!body.name) {
          throw new HttpError(400, 'BAD_REQUEST', 'Node name is required.');
        }
        const { node, event } = createNode(db, body);
        broadcastEvent(event);
        return sendJson(res, 201, { node });
      }

      // --- Listings ---
      if (method === 'GET' && pathname === '/api/listings') {
        requireAuth(db, req);
        const filters = {
          inStock: url.searchParams.get('inStock') === 'true',
          nodeId: url.searchParams.get('nodeId') || undefined,
          zone: url.searchParams.get('zone') || undefined,
        };
        return sendJson(res, 200, { listings: listListings(db, filters) });
      }

      if (method === 'POST' && pathname === '/api/listings/bulk') {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        if (!Array.isArray(body.listings) || body.listings.length === 0) {
          throw new HttpError(400, 'BAD_REQUEST', 'listings array must be non-empty.');
        }
        const result = bulkPublishListings(db, user, {
          listings: body.listings,
          newNode: body.newNode || null,
        });
        broadcastEvent(result.event);
        return sendJson(res, 201, {
          node: result.node,
          listings: result.listings,
          seq: result.event.seq,
        });
      }

      const listingPatchMatch = pathname.match(/^\/api\/listings\/([^/]+)$/);
      if (method === 'PATCH' && listingPatchMatch) {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        const result = updateListingWithVersionCheck(
          db,
          user,
          decodeURIComponent(listingPatchMatch[1]),
          body
        );
        broadcastEvent(result.event);
        return sendJson(res, 200, { listing: result.listing, seq: result.event.seq });
      }

      // --- Stock Availability Pings ---
      if (method === 'GET' && pathname === '/api/pings') {
        const { user } = requireAuth(db, req);
        return sendJson(res, 200, { pings: listPingsForUser(db, user) });
      }

      if (method === 'POST' && pathname === '/api/pings') {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        if (!body.listingId) {
          throw new HttpError(400, 'BAD_REQUEST', 'listingId is required.');
        }
        const result = createPing(db, user, {
          listingId: String(body.listingId),
          requestedQty: body.requestedQty ?? 1,
          lang: body.lang === 'mr' ? 'mr' : 'en',
        });
        broadcastEvent(result.event);
        return sendJson(res, 201, {
          ping: result.ping,
          node: result.node,
          seq: result.event.seq,
        });
      }

      const pingRespondMatch = pathname.match(/^\/api\/pings\/([^/]+)\/respond$/);
      if (method === 'POST' && pingRespondMatch) {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        const result = respondToPing(db, user, decodeURIComponent(pingRespondMatch[1]), {
          confirmed: Boolean(body.confirmed),
          lang: body.lang === 'mr' ? 'mr' : 'en',
        });
        broadcastEvent(result.event);
        return sendJson(res, 200, {
          ping: result.ping,
          listing: result.listing,
          seq: result.event.seq,
        });
      }

      // --- E2EE Buyer <-> Seller Chat on Confirmed Availability Checks ---
      const pingMessagesMatch = pathname.match(/^\/api\/pings\/([^/]+)\/messages$/);
      if (method === 'GET' && pingMessagesMatch) {
        const { user } = requireAuth(db, req);
        const pingId = decodeURIComponent(pingMessagesMatch[1]);
        const messages = listPingMessages(db, user, pingId);
        return sendJson(res, 200, { pingId, messages });
      }

      if (method === 'POST' && pingMessagesMatch) {
        const { user } = requireAuth(db, req);
        const pingId = decodeURIComponent(pingMessagesMatch[1]);
        const body = await readJsonBody(req);
        const result = createPingMessage(db, user, pingId, {
          ciphertext: body.ciphertext,
          iv: body.iv,
          alg: body.alg,
        });
        broadcastEvent(result.event);
        return sendJson(res, 201, {
          message: result.message,
          seq: result.event.seq,
        });
      }

      // --- Dispatch Orders (atomic reservation) ---
      if (method === 'GET' && pathname === '/api/dispatches') {
        const { user } = requireAuth(db, req);
        return sendJson(res, 200, { dispatches: listDispatchesForUser(db, user) });
      }

      if (method === 'POST' && pathname === '/api/dispatches') {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        if (!body.listingId) {
          throw new HttpError(400, 'BAD_REQUEST', 'listingId is required.');
        }
        const result = createDispatchOrder(db, user, {
          listingId: String(body.listingId),
          quantity: body.quantity,
          deliveryMode: body.deliveryMode || 'Factory Runner (Own Bike)',
          downtimeCostPerHr: body.downtimeCostPerHr ?? 40000,
          lang: body.lang === 'mr' ? 'mr' : 'en',
        });
        broadcastEvent(result.event);
        return sendJson(res, 201, {
          dispatch: result.dispatch,
          listing: result.listing,
          seq: result.event.seq,
        });
      }

      const dispatchVerifyMatch = pathname.match(/^\/api\/dispatches\/([^/]+)\/verify-code$/);
      if (method === 'POST' && dispatchVerifyMatch) {
        const { user } = requireAuth(db, req);
        const body = await readJsonBody(req);
        const result = verifyDispatchCode(
          db,
          user,
          decodeURIComponent(dispatchVerifyMatch[1]),
          {
            codeType: body.codeType,
            code: body.code,
          }
        );
        broadcastEvent(result.event);
        return sendJson(res, 200, {
          dispatch: result.dispatch,
          seq: result.event.seq,
        });
      }

      const dispatchAdvanceMatch = pathname.match(/^\/api\/dispatches\/([^/]+)\/advance$/);
      if (method === 'POST' && dispatchAdvanceMatch) {
        const { user } = requireAuth(db, req);
        const result = advanceDispatchOrder(
          db,
          user,
          decodeURIComponent(dispatchAdvanceMatch[1])
        );
        if (result.event) broadcastEvent(result.event);
        return sendJson(res, 200, {
          dispatch: result.dispatch,
          seq: result.event?.seq ?? null,
        });
      }

      // --- Admin Demo Reset ---
      if (method === 'POST' && pathname === '/api/admin/reset') {
        const { user } = requireAuth(db, req);
        if (user.role !== 'admin') {
          throw new HttpError(403, 'FORBIDDEN', 'Only cluster admins can reset demo data.');
        }
        const event = resetDatabaseToSeed(db);
        broadcastEvent(event);
        return sendJson(res, 200, {
          state: getStateSnapshot(db, user),
          seq: event.seq,
        });
      }

      if (pathname.startsWith('/api/')) {
        throw new HttpError(404, 'NOT_FOUND', `API route not found: ${method} ${pathname}`);
      }

      // --- Serve built SPA if dist/ exists ---
      if (method === 'GET' && serveStaticFile(res, pathname)) {
        return;
      }

      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Route not found.' });
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, {
          error: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        });
      }
      console.error('[sparepulse-api] Unhandled error:', err);
      return sendJson(res, 500, {
        error: 'INTERNAL_ERROR',
        message: 'Unexpected server error.',
      });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // Ignore close errors
      }
    }
    sseClients.clear();
  });

  return { server, db };
}

// Start directly when executed as main module
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || '127.0.0.1';
  const { server, db } = createSparePulseServer();

  server.listen(port, host, () => {
    const stats = getPublicStats(db);
    console.log(
      `[sparepulse-api] Listening on http://${host}:${port} (${stats.nodes} nodes, ${stats.listings} in-stock parts, SQLite WAL)`
    );
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
