# Smart Quick-Commerce Grocery System (SQGS) — QuickBasket

Ultra-fast grocery delivery (10–15 minutes) from hyper-local Paris **dark stores** within a 3 km delivery radius — ESILV Software Engineering & Development project, M1 2026–2027.

- **Live Deployment:** https://gcp.josephrayar.me
- **Backend:** Node.js 20 · Express 4 (ES modules) · MongoDB Atlas + Mongoose (`products`) · in-memory data (`darkStores`, `inventory`, `orders`, `payments`, `customers`, `pickers`, `riders`, `deliveries`, `fees`, `replenishments`)
- **Frontend:** React 18 · Vite (`client/`) · Leaflet (`^1.9.4`) + OpenStreetMap
- **Quality & CI/CD:** Vitest + Supertest (`coverage` thresholds) · ESLint · GitHub Actions CI + SSH deploy to GCP VM (`ivm1`)
- **Planning:** Jira project `SCRUM` on https://quickcommerce.atlassian.net

---

## Key Features

- **700+ Product Catalog Across 7 Categories:** Seeded with 20 baseline items plus 700 French grocery products in [catalog-extended.json](src/data/catalog-extended.json) (100 items each across *Fruits & Vegetables*, *Dairy & Eggs*, *Bakery*, *Pantry*, *Beverages*, *Snacks*, and *Household*) with real `https://` product images, loaded via `Product.seedIfEmpty()`.
- **Interactive Delivery Map & Location Picker:** Powered by Leaflet and OpenStreetMap (`LocationMapModal.jsx` and `DeliveryRouteMap.jsx`). Customers can click/drag a pin anywhere, search streets via Nominatim, use browser GPS with clear error recovery, view each dark store's 3 km coverage circle, persist their selected location in `localStorage`, and see live delivery routes in `OrderTracking`.
- **Quick Checkout & Dynamic Delivery Fees:** Live basket quotes (`POST /api/orders/quote`) with small-cart fee, demand-based surge multipliers, free delivery above €30, stock reservation/release, and payment handling (`card`, `wallet`, `cash_on_delivery`).
- **Unified Login & Strict Role Isolation:**
  - **Customer (`/`, `/login`, `/register`):** Default login page with `"Not a customer?"` links below for **Delivery Person** and **Store Manager**; customers see only the product showcase, cart, and order tracking. Clicking the top-left `QB` / `QuickBasket` logo returns to `/`.
  - **Delivery Partner (`/delivery/login`, `/delivery`):** Displays `PLACED`, `PICKING`, and `PACKED` orders ready to accept, mark picked up, move in transit, and mark delivered.
  - **Store Manager (`/manager/login`, `/manager`):** Pick & pack queue (`PickerPage`) with 2-minute target timer plus full access to add, edit, and delete products (`ProductManager`).
  - **Store Admin (`/admin`):** Silent admin sign-in from any portal (no public Admin Login link). Includes full account & role management, inline edits, account deletion, forced password-reset flag (`mustChangePassword` + `ForcePasswordModal` popup using `POST /api/auth/change-password`), and catalog management.

---

## Run Locally

```bash
npm install
cp .env.example .env        # set MONGO_URI (and optional MONGO_TEST_DB, PORT)
npm run dev                 # API server → http://localhost:3000

npm run client:install
npm run client:dev          # React app → http://localhost:5173 (proxies /api to :3000)
```

### Build, Lint & Tests

```bash
npm run lint                # ESLint check across src/, client/, and test/
npm run client:build        # Production Vite bundle in client/dist/
npm run test:unit           # Unit tests only (no database required)
npm test                    # Full Vitest suite (needs MONGO_URI; uses sqgs_test)
npm test -- --coverage      # Full suite with v8 coverage report in coverage/
```

---

## REST API

| Area | Method & route | Notes |
|---|---|---|
| Platform | `GET /` `/api` `/version` `/info` `/health` `/boom` | Service metadata & health check (`/boom` tests 500 error handling) |
| Products | `GET /api/products` · `GET /api/products/:id` | Supports `category` and `q` query filters (MongoDB) |
| Products (Staff) | `POST /api/products` · `PUT/DELETE /api/products/:id` | Protected (`manager` or `admin` Bearer token) |
| Dark stores | `GET/POST /api/darkstores` · `GET/PUT/DELETE /api/darkstores/:id` · `GET /api/darkstores/nearest?lat&lng` | 3 Paris hubs with 3 km delivery radius |
| Catalog | `GET /api/catalog?storeId=` or `?lat&lng` | Store products merged with live stock & availability |
| Quote & Orders | `POST /api/orders/quote` · `GET/POST /api/orders` · `GET/PUT/DELETE /api/orders/:id` | Quotes basket, reserves stock, manages order lifecycle |
| Payments | `GET /api/payments` · `GET /api/payments/:id` · `PUT /api/payments/:id/confirm` | Mock gateway (`tok_fail` declines; COD confirmation) |
| Auth | `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` · `POST /api/auth/change-password` | HMAC-SHA256 tokens, scrypt password hashing, forced reset support |
| Customers | `GET/POST /api/customers` · `GET/PUT/DELETE /api/customers/:id` | Admin lists accounts; Owner creates/edits/deletes users & roles |
| Inventory & Alerts | `GET/POST /api/inventory` · `GET/PUT/DELETE /api/inventory/:id` · `PATCH /api/inventory/:id/adjust` · `GET /api/inventory/alerts` · `PUT /api/inventory/alerts/:id/resolve` | Stock management & automatic low-stock alerts |
| Replenishment | `GET/POST /api/replenishments` · `GET/DELETE /api/replenishments/:id` · `PUT /api/replenishments/:id/ship` · `PUT /api/replenishments/:id/receive` | `REQUESTED → SHIPPED → RECEIVED` restock flow |
| Picker | `GET /api/pickers` · `GET /api/picker/queue?darkStoreId=` · `GET /api/picker/tasks` · `POST /api/picker/orders/:id/claim\|scan\|pack` | Picker scan-and-pack workflow under 120s target |
| Riders & Delivery | `GET/POST/PUT/DELETE /api/riders` · `PATCH /api/riders/:id/status` · `GET/POST/PUT/DELETE /api/deliveries` · `GET /api/deliveries/order/:orderId` · `PATCH /api/deliveries/:id/status` | Rider dispatch & delivery status updates |
| Fees | `GET/PUT /api/fees/config` · `GET /api/fees/surge/:darkStoreId` · `GET/POST/PUT/DELETE /api/fees/rules` | Delivery fee configuration & surge rules |

Order lifecycle: `PLACED → PICKING → PACKED → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED` before packing).

### Example Checkout

```bash
curl -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"customerId":"c1","address":{"lat":48.8566,"lng":2.3735},
       "items":[{"productId":1,"quantity":2},{"productId":9,"quantity":1}],
       "payment":{"method":"card","token":"tok_demo"}}'
```

---

## Project Structure

```
src/
  app.js, server.js
  db/          mongo.js (MongoDB Atlas connection)
  models/      product.model.js (Mongoose schema, middleware, query helpers)
  controllers/ product.controller.js
  middleware/  auth.js (requireAuth, requireAdmin, requireManagerOrAdmin, requireOwner)
  data/        db.js, seed.js, catalog-extended.json
  routes/      auth, catalog, core, customers, darkStores, deliveries, fees,
               inventory, orders, payments, picker, pickers, products, replenishment, riders
  services/    alertService, authService, deliveryFee, orderService, paymentService, stockService
  utils/       appInfo, asyncHandler, errorHandler, geo, httpError, productValidation, status
test/          integration tests + unit/ (Vitest + Supertest)
client/        React 18 + Vite frontend (App, Header, ProductGrid, ProductManager,
               LocationMapModal, DeliveryRouteMap, CartPanel, OrderTracking, ForcePasswordModal,
               RoleLoginPage, DeliveryPage, ManagerPage, PickerPage, AdminPage, Footer)
```

---

## CI/CD & Team Workflow

- **CI Pipeline (`.github/workflows/ci.yml`):** Runs `npm run lint`, `npm test -- --coverage` (against `mongo:7`), and `npm --prefix client run build` on pull requests and pushes to `main`. Pushing to `main` automatically deploys to GCP (`ivm1`).
- **Git Workflow:** Create a feature branch from `main` → open a PR against `main` → merge once CI checks are green.
