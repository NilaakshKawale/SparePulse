# SparePulse — Find Nearby Factory Spare Parts Fast

SparePulse helps factories, local dealers, and repair shops in industrial clusters (such as MIDC and MIHAN) find and share spare parts in minutes—even when inventory records are kept on paper notebooks, WhatsApp messages, or messy spreadsheets.

## Key Capabilities

- **Works with Imperfect Data**: Fuzzy matching normalizes OCR typos (`62O5 2rs` → `62052RS`), strips punctuation differences (`6205-2RS` vs `6205 rs`), bridges unit aliases (`1/2"`/`15mm`/`DN15`, `3/4"`/`20mm`/`DN20`, `1"`/`25mm`/`DN25`, `1.5"`/`40mm`/`DN40`, `2"`/`50mm`/`DN50`, `2.5"`/`65mm`/`DN65`, `3"`/`80mm`/`DN80`, `4"`/`100mm`/`DN100`) with accurate dynamic match reasons, and expands maintenance abbreviations (`brg`, `prox`, `vbelt`).
- **Simple Stock Sharing**: Upload a `.csv`/`.tsv`/`.txt` file or paste messy WhatsApp/notebook lines directly—SparePulse auto-extracts part names, codes, quantities, and shelf locations.
- **Speed from Request to Pickup**: Results are ranked by travel time and match quality, with 1-tap store availability checks (`Ask if Available`) and atomic 4-digit **Pickup Codes** (`Arrange Quick Pickup`) that reserve stock safely.
- **Multi-Tenant REST Backend & Live Sync**: Dedicated Node.js + SQLite (WAL mode) REST API replacing `localStorage` persistence—supporting authenticated sessions, tenant-isolated writes, optimistic concurrency (`version` checks returning `409 Conflict`), atomic stock reservations, and real-time Server-Sent Events (`/api/events`) for cross-device sync.
- **Bilingual (English & मराठी)**: Instant header toggle translates the entire interface—navigation, auth screen, search prompts, dynamic match reasons, reliability labels, pickup codes, stock sharing, and the growth plan—into Marathi.
- **Light & Dark Theme Toggle**: One-click Sun/Moon switch in both the header and sign-in screen applies a full dark theme across every view, persisted locally without flash on reload.
- **Proximity Search & Cluster Analytics**: Branch identities (`branchCode`, `gstin`, `shiftHours`, `dispatchBay`, `capabilities`, daily order capacity), WGS84 geo-coordinates with Haversine distance/ETA computation (`GET /api/nodes/nearby` + hub/GPS origin selector), and SQL-aggregated cluster-wide analytics (`GET /api/analytics`).
- **Start Small & Scale**: Interactive cluster map and 3-step rollout plan showing how to launch with ~10 nearby factories/dealers in one industrial pocket and expand across industrial belts.

## Architecture

- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`src/`)
- **Backend API**: Zero-dependency Node.js HTTP server (`server/index.mjs`) using built-in `node:sqlite` (`server/db.mjs`) and `node:crypto` (`server/auth.mjs`)
- **Database**: SQLite in WAL mode (`server/data/sparepulse.sqlite`, gitignored) with `tenants`, `users`, `sessions`, `listings`, `pings`, `dispatches`, and `audit_events` tables.

### API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health & SQLite WAL status |
| `GET` | `/api/public/stats` | Public | Aggregate network counts & demo account list |
| `POST` | `/api/auth/register` | Public | Register user + create new factory/shop tenant |
| `POST` | `/api/auth/login` | Public | Authenticate & issue revocable session cookie + token |
| `POST` | `/api/auth/logout` | Session | Revoke active session |
| `GET` | `/api/auth/me` | Auth | Active user & tenant profile |
| `GET` | `/api/state` | Auth | Full snapshot (`nodes`, `listings`, `pings`, `dispatches`, `lastSeq`) |
| `GET` | `/api/events` | Auth | Server-Sent Events stream for real-time cross-device sync |
| `GET` | `/api/nodes` | Auth | List all industrial cluster tenants (with branch metadata & GPS coords) |
| `GET` | `/api/nodes/nearby` | Auth | Haversine proximity search (`?lat=&lng=&radiusKm=`) |
| `GET` | `/api/analytics` | Auth | Cluster-wide SQL aggregations (zones, categories, sources, branch directory) |
| `POST` | `/api/nodes` | Admin | Add a new tenant store |
| `GET` | `/api/listings` | Auth | Query spare-part listings (`?zone=`, `?nodeId=`, `?inStock=true`) |
| `POST` | `/api/listings/bulk` | Auth | Publish parsed inventory (tenant-isolated for non-admins) |
| `PATCH` | `/api/listings/:id` | Auth | Update listing with optimistic concurrency (`expectedVersion`) |
| `GET` | `/api/pings` | Auth | List availability checks (scoped to tenant for non-admins) |
| `POST` | `/api/pings` | Auth | Send availability check to a store |
| `POST` | `/api/pings/:id/respond` | Supplier/Admin | Confirm held or mark out-of-stock (atomic ping + listing update) |
| `GET` | `/api/dispatches` | Auth | List pickup orders (scoped to tenant for non-admins) |
| `POST` | `/api/dispatches` | Auth | Create pickup order with atomic stock check & decrement (`409` on oversell) |
| `POST` | `/api/dispatches/:id/verify-code` | Buyer/Seller/Admin | Verify 4-digit Pickup Code (Seller) or Delivery Code (Buyer) |
| `POST` | `/api/dispatches/:id/advance` | Party/Admin | Advance pickup status (`400 BOTH_CODES_REQUIRED` if either code is unverified before delivery) |
| `POST` | `/api/admin/reset` | Admin | Reset database to clean seed state |

## Login Details (Seeded Demo Accounts)

Use any of the accounts below on the Sign-In screen (or click them directly under **Quick Demo Accounts**). You can also create a new factory/shop account from the **Register Factory / Shop** tab.

Passwords can be overridden via the `SPAREPULSE_ADMIN_PASSWORD` and `SPAREPULSE_DEMO_PASSWORD` environment variables.

| Role | Name | Factory / Store | Email | Password | Access / Notes |
| --- | --- | --- | --- | --- | --- |
| **Cluster Admin** | Cluster Admin (Nagpur Belt) | All Stores | `admin@sparepulse.local` | `admin1234` | Full cluster view: can verify both Pickup & Delivery codes, add new stores, and reset demo data |
| **Local Dealer** (`member`) | Suresh Agrawal | Mahalaxmi Industrial Bearings & Mill Store | `suresh@mahalaxmibearings.in` | `demo1234` | Seller on seeded order `DSP-4821` (Pickup Code `7492` verified); Buyer on completed `DSP-4798` |
| **Factory Store** (`member`) | Ramesh Deshmukh | Vidarbha Packaging & Corrugation Pvt Ltd | `ramesh@vidarbhapack.in` | `demo1234` | Buyer on seeded order `DSP-4821` (enter Delivery Code `3815` to close); Seller on completed `DSP-4798` |

## Run Locally

Requires Node.js 22.5+ (with built-in `node:sqlite`).

### Development (two terminals)

```bash
npm install
npm run dev:api   # Starts REST API on http://127.0.0.1:4000
npm run dev       # Starts Vite on http://localhost:5173 (proxies /api -> 4000)
```

### Single-Server Production Preview

```bash
npm run build
npm start         # Serves API + built SPA from http://127.0.0.1:4000
```
