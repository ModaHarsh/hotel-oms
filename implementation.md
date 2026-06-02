# HOTEL ORDER MANAGEMENT SYSTEM
## Complete Implementation Guide
**8-Week Build Plan | Full Stack | Production Grade**

> **What you are building:** A real-time digital ordering system for a hotel with four screens: waiter app, kitchen station displays, owner dashboard, and admin panel. This document is your complete guide from zero to live production.
>
> **Who this document is for:** A first-time developer comfortable with hardware and systems thinking (ROS2 background) but new to web development, servers, and databases.

| | |
|---|---|
| **Total cost** | One-time ~₹13,000 (mini-PC server) + ~₹1,000/year domain. No monthly cloud bill. |
| **Timeline** | 8 weeks, 4–6 hours/day |
| **Cursor budget** | $20/day is enough per phase if you batch prompts carefully |

---

## How to Use This Guide

This document is a step-by-step execution manual. Every task is one of two types:

| 🤖 CURSOR PROMPT TASK | 🟡 HUMAN TASK |
|---|---|
| Code that a Cursor AI agent generates for you. You provide the prompt, review the output, and run it. | Configuration, hardware setup, terminal commands, account creation, or decisions that require you personally. No AI can do these for you. |

Work through the guide **strictly in order**. Do not skip to a later week. Each week builds on the previous one. Attempting week 5 without completing week 3 will result in hours of debugging confusing errors.

> 💡 **TIP:** Every time you start a Cursor session, paste the full tech stack reference (Section 2) at the top of your first message. This gives the AI complete context and prevents it from suggesting the wrong libraries.

---

## 1. Complete Tech Stack Reference

> Paste this entire section into Cursor at the start of every new session.

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | `React 18 + TypeScript` | All four screens as React apps |
| Build tool | `Vite` | Fast builds, PWA plugin support |
| Styling | `Tailwind CSS` | Utility-first CSS, no custom CSS files |
| Routing | `React Router v6` | Navigation between screens |
| HTTP client | `native fetch API` | Sending orders to the server |
| Real-time | `native EventSource API` | Receiving live orders (SSE) |
| Server address | `Vite env var VITE_API_BASE_URL` | Single source for the API URL — never hardcoded |
| PWA | `vite-plugin-pwa` | Install to home screen, offline shell |
| Backend runtime | `Node.js v20 LTS` | Server-side JavaScript |
| Backend framework | `Fastify v4 + TypeScript` | HTTP server and API routes |
| Real-time server | `SSE (native Node streams)` | Push orders to kitchen screens |
| Auth | `@fastify/jwt + bcryptjs` | Password login, JWT tokens |
| DB client | `postgres npm package` | Raw SQL queries, no ORM |
| Config | `dotenv` | Environment variables |
| Process manager | `PM2` | Keep server alive in production |
| Database | `PostgreSQL 16` | All persistent data |
| DB GUI (dev) | `pgAdmin 4` | Visual database inspection |
| Migrations | `Plain .sql files` | Schema versioning |
| Server | `Local mini-PC (Intel N100, Ubuntu 24.04)` | On-LAN box runs API, DB, Nginx, apps — survives internet loss |
| Reverse proxy | `Nginx` | Route traffic, serve static files |
| SSL | `Let's Encrypt + Certbot (DNS-01)` | Valid HTTPS for the LAN domain `oms.yourdomain.com` |
| Remote access | `Cloudflare Tunnel (cloudflared)` | Exposes owner dashboard to the internet, no port-forwarding |
| DNS | `Cloudflare free tier` | Domain, LAN A record, tunnel hostname |
| Monitoring | `UptimeRobot free` | Uptime alerts via SMS/email |
| Version control | `Git + GitHub` | Code storage and version history |
| Deploy | `deploy.sh (rsync over LAN)` | Push build to the local server box |
| API testing | `Postman` | Test backend routes during development |

### Monorepo folder structure

```
/
├── apps/
│   ├── waiter/          ← React PWA (Android phones)
│   ├── kitchen/         ← React PWA (Raspberry Pi kiosk)
│   ├── owner/           ← React PWA (iPhone)
│   └── admin/           ← React SPA (any browser, any network)
├── server/              ← Fastify Node.js backend
├── db/
│   └── migrations/      ← .sql files run in order
└── infra/
    ├── nginx.conf
    ├── cloudflared/        ← tunnel config for owner remote access
    └── deploy.sh           ← push build to the local server box over the LAN
```

### Architecture: local-first deployment

The server does **not** live in the cloud. It runs on a small always-on mini-PC on the same LAN as the waiter phones and kitchen displays. This means live ordering keeps working even if the hotel's internet goes down — orders never leave the building. The owner's remote dashboard is the only piece that uses the internet, served through a free Cloudflare Tunnel.

> ⚠️ **GOLDEN RULE — never hardcode the server address.** Every app reaches the backend through a single Vite environment variable, `VITE_API_BASE_URL` (e.g. `http://localhost:3001` in dev, `https://oms.yourdomain.com` in production). The server location must never be written as a literal string inside a component — centralise it in one `api.ts` helper per app. This one discipline keeps the system portable: moving to a cloud VPS later becomes a one-line config change instead of a code hunt. The same applies to the kitchen SSE URL and the server's CORS allowed-origin — read them from config, not hardcoded literals.

---

## 2. Pre-Build Setup
### Do This First — Before Any Code

These are all human tasks. Complete every single one before opening Cursor. None of these require coding knowledge.

### 2.1 Accounts to create

> 🟡 **HUMAN TASK:** Create a GitHub account at github.com if you do not have one. This is where all your code lives.

> 🟡 **HUMAN TASK (hardware):** Source a small fanless mini-PC to act as the local server — an Intel N100 box with 8GB RAM and an SSD (~₹12,000–15,000) is ideal. It must have an Ethernet port. This runs Ubuntu and hosts the whole system. (A Raspberry Pi 5 with an SSD works too, but a mini-PC with proper storage is more reliable for the database, which lives on this box.)

> 🟡 **HUMAN TASK:** Create a Cloudflare account at cloudflare.com (free). You will use it for DNS, the HTTPS certificate (DNS-01), and the owner's remote-access tunnel in Week 7.

> 🟡 **HUMAN TASK:** Create a UptimeRobot account at uptimerobot.com (free). Set up nothing yet — just have the account ready.

### 2.2 Software to install on your laptop

Install all of these before starting Week 1:

1. Node.js v20 LTS — download from nodejs.org. This also installs npm automatically.
2. VS Code — download from code.visualstudio.com
3. Cursor — download from cursor.com. This is your AI coding IDE. It runs on top of VS Code.
4. Git — download from git-scm.com
5. pgAdmin 4 — download from pgadmin.org. For inspecting your database visually.
6. Postman — download from postman.com. For testing your API routes.
7. PostgreSQL 16 — download from postgresql.org. Install locally for development.

### 2.3 Buy a domain name

> 🟡 **HUMAN TASK:** Buy a .com domain from Namecheap (namecheap.com) or Cloudflare Registrar (cloudflare.com/products/registrar). Something like `hotelname-orders.com`. Cost: ~₹1,000/year. In Week 7 you will point `oms.yourdomain.com` at your local server's LAN IP (for in-building HTTPS) and use a Cloudflare Tunnel hostname for the owner's remote access. Cloudflare Registrar is recommended since you'll manage DNS there anyway.

### 2.4 Create the GitHub repository

> 🟡 **HUMAN TASK:** On github.com, create a new repository called `hotel-oms`. Set it to Private. Do not initialise with a README — leave it completely empty. You will push code to it from your laptop in Week 1.

---

## 3. Week-by-Week Implementation

Each week has a clear deliverable. Do not consider a week complete until its deliverable works end-to-end on your laptop.

---

## WEEK 1 — JavaScript + HTML + CSS Foundations
**Phase 1 — Foundations**

You will not write production code this week. You are building the mental model you need for every week after. By Friday you will have a static mock of the waiter app that looks real.

### What to learn this week (in order)

1. JavaScript variables, functions, arrays, objects — 1 day
2. The DOM — how JavaScript controls what you see in a browser — half a day
3. CSS flexbox and basic layout — half a day
4. How a browser loads an HTML file and what a script tag does — 1 hour

> 📖 **RESOURCE:** Use javascript.info — it is the best free JavaScript reference in existence. Read Parts 1 and 2 only. Skip everything else.

### Day 4-5: Build the static waiter UI

---
#### 🤖 CURSOR PROMPT — Week 1: Static Waiter App UI

```
I am building a hotel order management system. I am a complete beginner.
Tech stack: React 18, TypeScript, Vite, Tailwind CSS.

Create a brand new Vite + React + TypeScript project called 'waiter' inside
an 'apps' folder. Install Tailwind CSS and configure it correctly.

Build a static waiter app UI with:
- A top bar showing 'Table 5' and a search bar
- A horizontal category tab bar: Starters, Mains, Drinks, Desserts, Tandoor
- A grid of menu item cards, each showing: item name, price, a + button
- A bottom bar showing 'Order (3 items)' and a Confirm button

Use ONLY hardcoded static data — no API calls, no state management yet.
Make it look clean and usable on a mobile screen (375px wide).
Use Tailwind for all styling. No custom CSS files.
```
---

> 🟡 **HUMAN TASK:** After Cursor generates the code: open a terminal in the waiter folder, run `npm install` then `npm run dev`. Open localhost:5173 in your browser. You should see the UI. If it errors, paste the error back into Cursor and say 'fix this error'.

> ✅ **WEEK 1 DELIVERABLE:** A static waiter app UI running in your browser at localhost:5173. Looks right, no logic yet.

---

## WEEK 2 — React State + Full Waiter App Logic
**Phase 1 — Foundations**

This week you turn the static UI into a working interactive app. By Friday, a waiter can select a table, browse the menu, add items, and confirm an order — all in the browser, no server yet.

### What to learn this week

1. React useState — how components remember things
2. React useEffect — how components react to changes
3. Props — how parent components pass data to children
4. Array methods: .map(), .filter(), .find() — you will use these constantly

---
#### 🤖 CURSOR PROMPT — Week 2: Waiter App Interactivity

```
I have a static waiter app UI built with React 18, TypeScript, Vite, Tailwind.
Now make it fully interactive using React state only (no backend yet).

Requirements:
1. Table selection screen on first load — waiter picks from tables 1-20
2. Category tabs filter the menu items shown
3. Search bar filters items by name in real time
4. Tapping an item opens a small modal: quantity selector + optional note field
5. Cart state: tracks all added items, quantities, notes
6. Bottom bar shows live item count and total price
7. Confirm Order button shows a summary and then clears the cart

Use this hardcoded menu data for now (replace later with API):
[
  {id:1, name:'Paneer Tikka', price:280, category:'Starters', station:'Tandoor'},
  {id:2, name:'Dal Makhani', price:220, category:'Mains', station:'Indian'},
  {id:3, name:'Kung Pao Chicken', price:320, category:'Mains', station:'Chinese'},
  {id:4, name:'Chicken Tikka', price:350, category:'Starters', station:'Tandoor'},
  {id:5, name:'Hakka Noodles', price:240, category:'Mains', station:'Chinese'},
  {id:6, name:'Mango Lassi', price:120, category:'Drinks', station:'Indian'},
]

Keep all state in the App component. No external state library.
```
---

> 📝 **ADDED IN BUILD — editable cart review step (front-end only):** On top of the 7 requirements above, the waiter app includes a **cart review sheet** so the items added to a table are visible and editable *before* the order is placed (the bottom bar opens it instead of confirming directly). In the sheet the waiter can see every line (name, per-unit price, note), change quantities with +/− steppers, and remove lines; "Confirm Order" then sends and clears the cart. This is pure React state (component `CartSheet.tsx`) and adds **no** throwaway backend logic — the cart shape stays `{ item, quantity, note }`, so confirming later maps directly to the Week 4 `POST /api/orders` body:
> `{ tableNumber, items: cart.map(l => ({ menuItemId: l.item.id, quantity: l.quantity, note: l.note })) }`.
>
> Note: viewing a table's **previously placed** order history (across rounds) is intentionally NOT in the waiter app — that is persisted in Week 4 (`table_sessions`) and surfaced on the Week 6 owner dashboard. Re-opening a table to edit/add to an *existing* order (blueprint behaviour) also depends on the Week 4 backend and is added then.

> 🟡 **HUMAN TASK:** Test the full flow yourself: select a table, add 3 items with notes, open the cart to review/adjust quantities and remove an item, then confirm the order. Make sure it works. Anything broken — paste the error or describe the problem to Cursor.

---
#### 🤖 CURSOR PROMPT — Week 2: Monorepo Setup

```
Set up an npm workspaces monorepo at the root of the project.
The structure should be:

/
├── apps/
│   ├── waiter/     (already exists)
│   ├── kitchen/    (create empty Vite+React+TS+Tailwind app)
│   ├── owner/      (create empty Vite+React+TS+Tailwind app)
│   └── admin/      (create empty Vite+React+TS+Tailwind app)
├── server/         (create empty Node.js+TypeScript folder)
├── db/
│   └── migrations/ (empty folder)
└── package.json    (root workspace config)

Configure the root package.json with npm workspaces.
Add a root script: 'dev:waiter' that runs only the waiter app.
Do not touch the existing waiter app code.
```
---

> 🟡 **HUMAN TASK:** Initialise git: open terminal at project root, run `git init`, `git add .`, `git commit -m "initial commit"`. Then push to your GitHub repo using the instructions GitHub shows you.

> ✅ **WEEK 2 DELIVERABLE:** Fully interactive waiter app in the browser. Monorepo structure on GitHub.

---

## WEEK 3 — Node.js + Fastify — Your First Server
**Phase 2 — Core Build**

This is the week everything clicks. You will build your first real server and connect the waiter app to it. By Friday, the menu will come from your server, not hardcoded data.

### What to learn this week

1. What HTTP is — request, response, status codes (200, 404, 500)
2. What a REST API is — GET fetches data, POST sends data
3. What TypeScript types and interfaces are — you will write them constantly
4. What async/await is — almost every server operation is asynchronous

> 🤖 **ROS2 PARALLEL:** Your Fastify server is your ROS2 master. Each route (/api/menu, /api/orders) is like a topic. GET is subscribe. POST is publish. The database is persistent storage — like rosbag but queryable.

---
#### 🤖 CURSOR PROMPT — Week 3: Fastify Server Setup

```
Set up a Node.js + Fastify + TypeScript server in the /server folder of my monorepo.

Tech: Node.js v20, Fastify v4, TypeScript, dotenv, @fastify/cors

Create these files:
- server/src/index.ts — main entry point, starts server on port 3001
- server/src/routes/menu.ts — GET /api/menu returns hardcoded menu array
- server/src/routes/health.ts — GET /api/health returns {status: 'ok'}
- server/tsconfig.json — TypeScript config
- server/package.json — with scripts: dev (tsx watch), build (tsc), start

The hardcoded menu should match this exact structure:
{ id, name, price, category, station, available: boolean }

Enable CORS so the React app on localhost:5173 can call it.
Use @fastify/cors plugin for this.
Add a root script to package.json: 'dev:server' that runs the server.
```
---

> 🟡 **HUMAN TASK:** Test the server: run `npm run dev:server` from the root. Open Postman. Make a GET request to `http://localhost:3001/api/menu`. You should see your menu JSON. If you get an error, paste it into Cursor.

---
#### 🤖 CURSOR PROMPT — Week 3: Connect Waiter App to Server

```
Update the waiter app to fetch menu data from the Fastify server instead of
using hardcoded data.

IMPORTANT — do not hardcode the server URL anywhere. Read it from a Vite env var.
Create apps/waiter/.env with:
  VITE_API_BASE_URL=http://localhost:3001
and create apps/waiter/.env.example with the same key (no secret value).
Create a single helper apps/waiter/src/api.ts that reads
import.meta.env.VITE_API_BASE_URL once and builds all request URLs from it
(e.g. `${API_BASE}/api/menu`). Every fetch in the app must go through this helper
so the base URL appears in exactly one place.

Changes needed:
1. Remove the hardcoded menu array from the React app
2. Use useEffect + fetch (via api.ts) to GET `${VITE_API_BASE_URL}/api/menu` on load
3. Show a loading spinner while fetching
4. Show an error message if the fetch fails
5. TypeScript: define a MenuItem interface matching
   {id, name, price, category, station, available}
   and type the state correctly

Do not change any other UI logic — just replace the data source.
```
---

> ✅ **WEEK 3 DELIVERABLE:** Waiter app fetches menu from your own Node server. Both running locally. Tested in Postman.

---

## WEEK 4 — PostgreSQL + Full Order Flow
**Phase 2 — Core Build**

This is the most technically dense week. By Friday, orders will save to a real database and you will be able to read them back. This is the foundation every other screen sits on.

### What to learn this week

1. SQL basics: CREATE TABLE, INSERT, SELECT, WHERE, JOIN
2. What a primary key and foreign key are
3. What a transaction is and why it matters
4. How to use pgAdmin to view your tables and run queries manually

---
#### 🤖 CURSOR PROMPT — Week 4: Database Schema

```
Create the PostgreSQL database schema for the Hotel OMS.
Write this as a migration file: db/migrations/001_initial_schema.sql

Tables needed:

stations: id, name (e.g. 'Indian', 'Chinese', 'Tandoor', 'Continental')

menu_items: id, name, description, price (integer paise, not decimal),
  category, station_id (FK to stations), available (boolean), created_at

tables: id, number (1-20), status ('free' | 'occupied')

table_sessions: id, table_id (FK), opened_at, closed_at (nullable)

orders: id, session_id (FK to table_sessions), created_at, status ('pending'|'done')

order_items: id, order_id (FK), menu_item_id (FK), quantity, note (text, nullable)

Also write: db/migrations/002_seed_data.sql
Seeds: 4 stations, 12 menu items across all stations, tables 1-20 all free.

Include comments explaining each table.
```
---

> 🟡 **HUMAN TASK:** Run the migrations: open pgAdmin, connect to your local PostgreSQL, create a database called `hotel_oms`. Open the Query Tool. Paste and run `001_initial_schema.sql`, then `002_seed_data.sql`. Check the Tables panel — you should see all 6 tables with data.

---
#### 🤖 CURSOR PROMPT — Week 4: Connect Server to PostgreSQL

```
Connect the Fastify server to the local PostgreSQL database.

1. Install the 'postgres' npm package (NOT pg, NOT knex, NOT prisma — use 'postgres')
2. Create server/src/db.ts — initialises the postgres client using env vars:
   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
3. Update GET /api/menu to query the menu_items table joined with stations
   Return: id, name, price, category, station name, available
4. Create POST /api/orders with this request body type:
   { tableNumber: number, items: [{menuItemId: number, quantity: number, note?: string}] }
   This endpoint should:
   a. Find or create a table_session for this table
   b. Insert a new order row
   c. Insert order_items rows for each item
   d. Update the table status to 'occupied'
   e. Return the created order with all items
   Wrap steps a-d in a single SQL transaction.
5. Create a .env file in /server with placeholder values
6. Add .env to .gitignore
```
---

> 🟡 **HUMAN TASK:** Test in Postman: POST to `http://localhost:3001/api/orders` with a sample body. Then open pgAdmin and check the orders and order_items tables — you should see your test order. This is the most important test of the entire project so far.

---
#### 🤖 CURSOR PROMPT — Week 4: Waiter App Sends Real Orders

```
Update the waiter app's Confirm Order flow to POST the order to the server.

1. When waiter taps Confirm, send POST to `${VITE_API_BASE_URL}/api/orders`
   (use the same api.ts helper from Week 3 — never hardcode the URL)
2. Show a loading state on the button while the request is in flight
3. On success: show a success toast ('Order sent to kitchen!'), clear the cart
4. On failure: show an error toast ('Failed to send — tap to retry')
   Store the pending order in React state so they can retry without re-entering
5. Disable the Confirm button if the cart is empty

This retry logic is critical — a waiter must never lose an order due to a
momentary Wi-Fi dropout.
```
---

> ✅ **WEEK 4 DELIVERABLE:** End-to-end order flow. Waiter confirms order → saves to PostgreSQL. Verified in pgAdmin.

---

## WEEK 5 — Real-Time SSE + Kitchen Display
**Phase 3 — Screens + Real-Time**

The most satisfying week. By Friday, an order placed on the waiter app will appear on the kitchen screen within 2 seconds — no refresh. This is the core magic of the system.

> 🤖 **ROS2 PARALLEL:** SSE is exactly like a ROS2 subscriber. The kitchen screen opens a persistent connection to `/api/kitchen/stream?station=Indian` and waits. When an order arrives at that station, the server publishes it down the stream. The kitchen screen receives it and renders it. Zero polling.

---
#### 🤖 CURSOR PROMPT — Week 5: SSE Server Implementation

```
Add Server-Sent Events (SSE) to the Fastify server for real-time kitchen updates.

1. Create server/src/sse.ts — a simple SSE connection manager:
   - Maintains a Map<string, Set<SSEClient>> keyed by station name
   - addClient(station, res) — adds a client to a station's set
   - removeClient(station, res) — removes on disconnect
   - broadcast(station, data) — sends JSON event to all clients for that station

2. Create GET /api/kitchen/stream route:
   - Accepts query param: ?station=Indian
   - Sets headers: Content-Type: text/event-stream, Cache-Control: no-cache
   - Registers the client in sse.ts
   - Sends a 'connected' heartbeat event immediately
   - Sends a heartbeat comment ': ping' every 30 seconds to keep alive
   - On client disconnect (req.socket close event), removes from sse.ts

3. Update POST /api/orders:
   After saving to DB, group order items by station_id
   For each station group, call sse.broadcast(stationName, orderData)
   The broadcast payload: {orderId, tableNumber, items: [{name, qty, note}], createdAt}

Use only native Node.js — no socket.io, no external real-time library.
```
---

> 🟡 **HUMAN TASK:** Test SSE manually: open a browser tab to `http://localhost:3001/api/kitchen/stream?station=Indian`. Keep it open. In Postman, POST a new order with an Indian station item. You should see the order data appear in the browser tab within 1 second.

---
#### 🤖 CURSOR PROMPT — Week 5: Kitchen Display App

```
Build the kitchen display React app in apps/kitchen/.

This app runs full-screen on a monitor. It shows only orders for ONE station.
The station name is read from an environment variable: VITE_STATION_NAME
The server URL is read from VITE_API_BASE_URL (same convention as the waiter app —
create apps/kitchen/.env and a shared api.ts helper; never hardcode the URL).

UI requirements:
1. Top bar: station name (e.g. 'INDIAN STATION'), current time
2. Active orders grid — each order card shows:
   - Table number (large, prominent)
   - Time received (e.g. '2 min ago')
   - List of items with quantity and note
   - DONE button (green, large — easy to tap with kitchen gloves)
3. When DONE is clicked: POST to `${VITE_API_BASE_URL}/api/orders/:id/done`, remove card from screen
4. A subtle 'Completed' section at the bottom showing last 5 completed orders

Real-time connection:
- Use the native EventSource API to connect to `${VITE_API_BASE_URL}/api/kitchen/stream?station=${VITE_STATION_NAME}` — read both values from env vars, never hardcode the server URL
- On 'message' event: add the new order to the active orders state
- Implement auto-reconnect: if EventSource closes, reconnect after 3 seconds
- Show a small 'Reconnecting...' indicator if connection is lost

Design: dark background (#1a1a2e), high contrast white text.
Large text throughout — readable from 1.5 metres away.
```
---

---
#### 🤖 CURSOR PROMPT — Week 5: Mark as Done API Route

```
Add the mark-as-done endpoint to the Fastify server.

POST /api/orders/:id/done
- Updates the order status to 'done' in the database
- Records a completed_at timestamp
- Returns {success: true, orderId}
- Returns 404 if order not found
- Returns 400 if order is already marked done

Add a completed_at column (nullable timestamp) to the orders table.
Write this as a new migration file: db/migrations/003_add_completed_at.sql
```
---

> 🟡 **HUMAN TASK:** Full end-to-end test: open the kitchen app in one browser tab (`npm run dev` in apps/kitchen). Open the waiter app in another tab. Place an order with an Indian station item. Watch it appear on the kitchen screen in real time. Click DONE. Verify it disappears. Check pgAdmin — order status should be 'done'.

> ✅ **WEEK 5 DELIVERABLE:** Order placed on waiter app appears on kitchen screen in real time. Mark as done works. The core system is complete.

---

## WEEK 6 — Owner Dashboard + Admin Panel
**Phase 3 — Screens + Real-Time**

The remaining two screens. By Friday all four screens work and are connected to the same backend. The system is functionally complete locally.

---
#### 🤖 CURSOR PROMPT — Week 6: Auth System

```
Add JWT authentication to the Fastify server.

1. Install @fastify/jwt and bcryptjs
2. Create an admin_users table in a new migration 004_auth.sql:
   id, username (unique), password_hash, role ('owner' | 'admin'), created_at
3. Seed one owner user and one admin user in the migration
   Hash passwords with bcryptjs (cost factor 12)
4. POST /api/auth/login:
   Body: {username, password}
   - Find user by username
   - Compare password with bcrypt.compare
   - On success: return JWT signed with a secret from env var JWT_SECRET
     Token payload: {userId, username, role}, expires in 24h
   - On failure: always return 401 (never reveal if username or password is wrong)
5. Create a Fastify preHandler hook 'requireAuth' that:
   - Reads Authorization: Bearer <token> header
   - Verifies the JWT
   - Attaches decoded payload to request.user
   - Returns 401 if missing or invalid
6. Apply requireAuth to all /api/admin/* and /api/owner/* routes
```
---

---
#### 🤖 CURSOR PROMPT — Week 6: Owner Dashboard

```
Build the owner dashboard React PWA in apps/owner/.

This is a read-only app. It shows a live view of the restaurant.

Screens:

1. Login screen — username + password form, calls POST /api/auth/login,
   stores JWT in memory (not localStorage), redirects to dashboard

2. Floor view (main screen):
   - Grid of table cards, each showing table number and status
   - Free tables: light gray background
   - Occupied tables: green background with time since first order
   - Tapping an occupied table opens the table detail view
   - Auto-refreshes every 30 seconds via polling (GET /api/owner/tables)

3. Table detail view (when a table is tapped):
   - Full order history for current session
   - Every item ordered, quantity, note, which round it came in, exact timestamp
   - Running total value of the session

4. Summary panel (tab at bottom):
   - Total orders today
   - Top 5 most ordered items today
   - Orders by hour chart (simple bar, use recharts library)

API routes needed (add to server with requireAuth):
GET /api/owner/tables — all tables with current session info
GET /api/owner/tables/:id/session — full order history for current session
GET /api/owner/summary — today's totals and top items
```
---

---
#### 🤖 CURSOR PROMPT — Week 6: Admin Panel

```
Build the admin panel React SPA in apps/admin/.

This is the control room. Accessible from any browser on any network.

1. Login screen — same pattern as owner dashboard

2. Menu management tab:
   - Table of all menu items: name, price, category, station, available toggle
   - Add new item form: name, description, price, category, station dropdown
   - Edit any item inline
   - Delete item (with confirmation dialog)
   - Toggle available/unavailable (affects waiter app immediately)

3. Tables tab:
   - List of all tables with status
   - Add table, remove table
   - Mark table as cleared (closes current session)

4. Stations tab:
   - List of stations
   - Reassign a menu item to a different station

API routes needed (add to server with requireAuth, role='admin' only):
GET/POST/PUT/DELETE /api/admin/menu-items
PUT /api/admin/menu-items/:id/station
GET/POST/DELETE /api/admin/tables
POST /api/admin/tables/:id/clear
```
---

> 🟡 **HUMAN TASK:** Final local test: run all four apps and the server simultaneously. Place an order on the waiter app. See it on the kitchen screen. Check the owner dashboard shows the table as occupied. Go to the admin panel and change a menu item price. Refresh the waiter app — the new price should show.

> ✅ **WEEK 6 DELIVERABLE:** All four screens working locally. The complete system is functional end-to-end on your laptop.

---

## WEEK 7 — Deploy to the Local Server
**Phase 4 — Deploy + Polish**

You are putting the system onto the always-on mini-PC that lives on the hotel LAN. The waiter phones and kitchen displays talk to it directly over the network, so live service never depends on the internet. The owner's remote dashboard is exposed separately through a free Cloudflare Tunnel. Take it slow — every step is documented.

### Step 1 — Prepare the local server box

> 🟡 **HUMAN TASK:** Install Ubuntu Server 24.04 on the mini-PC. Connect it to the network switch via Ethernet. On your router's admin page, create a DHCP reservation so the box always gets the same LAN IP (e.g. `192.168.1.50`). Note this IP. Generate an SSH key on your laptop if you don't have one (`ssh-keygen -t ed25519`) and copy it to the box (`ssh-copy-id youruser@192.168.1.50`).

### Step 2 — Initial server setup

> 🟡 **HUMAN TASK:** SSH into the box from your laptop on the same LAN: `ssh youruser@192.168.1.50`. Run these commands in order:
> ```bash
> sudo apt update && sudo apt upgrade -y
> sudo apt install -y nginx certbot python3-certbot-dns-cloudflare git curl
> curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
> sudo apt install -y nodejs
> sudo npm install -g pm2
> sudo apt install -y postgresql postgresql-contrib
> sudo systemctl enable postgresql && sudo systemctl start postgresql
> ```

### Step 3 — Set up PostgreSQL on the server

> 🟡 **HUMAN TASK:** On the box, run:
> ```sql
> sudo -u postgres psql
> CREATE DATABASE hotel_oms;
> CREATE USER omsuser WITH ENCRYPTED PASSWORD 'your_strong_password';
> GRANT ALL PRIVILEGES ON DATABASE hotel_oms TO omsuser;
> \q
> ```
> Then run your migration files (`001`…`004`) on the server database, in order.

> 🟡 **HUMAN TASK (backup):** Set up a nightly backup so you never lose the menu, tables, and order history if the SSD fails. Add a cron job that runs `pg_dump hotel_oms` to a timestamped file and copies it to a second location (a USB drive on the box, or a free cloud storage sync). The guide never created data you can't afford to lose until now — this is the moment to protect it.

### Step 4 — DNS: point the LAN domain at the server box

> 🟡 **HUMAN TASK:** Log into Cloudflare. Add your domain (change nameservers at your registrar to Cloudflare's if you haven't). In Cloudflare DNS, add an A record: name `oms`, value = your server box's LAN IP (e.g. `192.168.1.50`), proxy status **OFF (grey cloud / DNS only)**. This makes `oms.yourdomain.com` resolve to the local box for every device on the hotel network. It will not resolve from outside the LAN — that's intended; the kitchen and waiters are always on the LAN.

### Step 5 — Get a real HTTPS certificate (DNS-01)

Because the server has a private IP, the normal Certbot HTTP challenge can't reach it from the internet. Use the DNS-01 challenge instead — it proves domain ownership via a Cloudflare DNS TXT record, so it works even for a LAN-only address. A valid cert is required for the waiter PWA to install and run over HTTPS.

> 🟡 **HUMAN TASK:** In Cloudflare, create an API token (permission: Zone → DNS → Edit, for your zone). On the box, save it to `/root/.cloudflare.ini` and lock it down:
> ```bash
> echo "dns_cloudflare_api_token = YOUR_TOKEN" | sudo tee /root/.cloudflare.ini
> sudo chmod 600 /root/.cloudflare.ini
> ```
> Then issue the certificate:
> ```bash
> sudo certbot certonly --dns-cloudflare \
>   --dns-cloudflare-credentials /root/.cloudflare.ini \
>   -d oms.yourdomain.com
> ```
> Certbot installs a systemd timer that auto-renews every ~60 days. Renewal needs internet — the 4G failover covers this.

### Step 6 — Configure Nginx

---
#### 🤖 CURSOR PROMPT — Week 7: Nginx Configuration

```
Write a production Nginx configuration file for the Hotel OMS, served from a
local Ubuntu server box.

The system has:
- Domain: oms.yourdomain.com (resolves to this box's private LAN IP)
- A valid TLS cert already issued by Certbot at:
  /etc/letsencrypt/live/oms.yourdomain.com/fullchain.pem
  /etc/letsencrypt/live/oms.yourdomain.com/privkey.pem
- Fastify API running on localhost:3001
- Four built React apps as static files in these folders:
  /var/www/oms/waiter/
  /var/www/oms/kitchen/
  /var/www/oms/owner/
  /var/www/oms/admin/

Routing rules:
- /api/* → proxy to localhost:3001
- /kitchen → serve kitchen/index.html
- /owner → serve owner/index.html
- /admin → serve admin/index.html
- /* → serve waiter/index.html (default)

Include:
- A full HTTPS server block on port 443 using the cert paths above
- An HTTP server block on port 80 that redirects to HTTPS
- SSE-specific proxy settings for /api/kitchen/stream
  (proxy_buffering off, proxy_read_timeout 1h, Connection keep-alive)
- Gzip compression for static assets
- Cache headers for static assets (1 year for hashed files)
- Security headers (X-Frame-Options, X-Content-Type-Options)
```
---

> 🟡 **HUMAN TASK:** Copy the nginx.conf to `/etc/nginx/sites-available/oms`. Symlink it: `sudo ln -s /etc/nginx/sites-available/oms /etc/nginx/sites-enabled/`. Test: `sudo nginx -t`. If it passes: `sudo systemctl restart nginx`.

### Step 7 — Deploy the apps and start the server

This is a local box on your LAN (not a public cloud server), so deployment is a simple push from your laptop over the network rather than a GitHub Actions pipeline. (You can add GitHub Actions later if you ever move to a cloud VPS — the build steps are identical.)

---
#### 🤖 CURSOR PROMPT — Week 7: Local Deploy Script

```
Write a simple deploy script infra/deploy.sh that I run from my laptop to push
a new build to the local server box over the LAN.

The script should:
1. Read the server host from an env var DEPLOY_HOST (do not hardcode the IP)
2. Run `npm install` at the repo root
3. Build all four React apps (npm run build in each app under apps/)
   — each app must be built with VITE_API_BASE_URL=https://oms.yourdomain.com
4. rsync each app's dist/ folder to the box, e.g.
   rsync -av apps/waiter/dist/ "$DEPLOY_HOST:/var/www/oms/waiter/"
   (repeat for kitchen, owner, admin)
5. rsync the server/ folder to the box at ~/oms-server/
6. SSH into the box and run:
   cd ~/oms-server && npm install && pm2 restart oms-server

Keep it simple and readable, with echo statements between steps.
```
---

> 🟡 **HUMAN TASK:** First start: build and copy the apps using the script (`DEPLOY_HOST=youruser@192.168.1.50 bash infra/deploy.sh`). Then SSH into the box, create `/server/.env` with the production DB credentials and `JWT_SECRET`, and start the server: `pm2 start npm --name oms-server -- start`. Then `pm2 save` and `pm2 startup` (run the command it prints) so it restarts on reboot. From a phone on the hotel WiFi, open `https://oms.yourdomain.com` — you should see the waiter app with a valid padlock.

### Step 8 — Owner remote access via Cloudflare Tunnel

The tunnel lets your dad open the dashboard from anywhere without exposing the box to the public internet or forwarding any ports.

> 🟡 **HUMAN TASK:** On the server box, install cloudflared and create a tunnel:
> ```bash
> curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o cloudflared
> sudo install cloudflared /usr/local/bin/cloudflared
> cloudflared tunnel login
> cloudflared tunnel create oms
> ```
> Create a config that routes a public hostname to the local Nginx, and add the DNS route:
> ```bash
> cloudflared tunnel route dns oms owner.yourdomain.com
> ```
> In the tunnel's `config.yml`, set the ingress so `owner.yourdomain.com` points at the local server (`https://oms.yourdomain.com` via `127.0.0.1`, with `noTLSVerify` if needed). Then install it as a service so it runs on boot:
> ```bash
> sudo cloudflared service install
> ```
> Now the owner opens `https://owner.yourdomain.com` from anywhere. If the hotel internet is down, only this remote view is unavailable — the kitchen and waiter apps keep running on the LAN.

> ✅ **WEEK 7 DELIVERABLE:** The system runs on the local server box. Waiter phones and kitchen displays reach it over the LAN at `https://oms.yourdomain.com` — working even with the internet unplugged. The owner can view the dashboard remotely via the Cloudflare Tunnel. A nightly database backup is running.

---

## WEEK 8 — PWA + Raspberry Pi + Hardening + Live Test
**Phase 4 — Deploy + Polish**

The final week. You are turning the system from 'technically works' to 'survives a real dinner service'. Hardware configuration, stress testing, and edge case handling.

### 8.1 PWA Installation

---
#### 🤖 CURSOR PROMPT — Week 8: PWA Manifest Configuration

```
Configure the PWA settings for the waiter app and owner dashboard.

For both apps/waiter/ and apps/owner/:

1. Update vite.config.ts to use vite-plugin-pwa with these settings:
   - name: 'OMS Waiter' / 'OMS Owner'
   - short_name: 'Waiter' / 'Owner'
   - display: 'standalone' (removes browser UI completely)
   - background_color and theme_color matching the app design
   - icons: 192x192 and 512x512 PNG (generate placeholder icons)
   - start_url: '/'
   - orientation: 'portrait' for waiter, 'any' for owner

2. Add offline fallback: if the network is unavailable, show a clear
   'No connection — your last action may not have saved' screen
   rather than a blank white error page.

3. Cache the menu data in the service worker so the menu loads
   instantly even before the API responds.
```
---

> 🟡 **HUMAN TASK:** Install waiter PWA on Android (must be on the hotel WiFi): open Chrome, go to `https://oms.yourdomain.com`. Tap the three-dot menu → 'Add to Home Screen'. The app should install with its own icon. Open it — there should be no browser bar. Test the full order flow on the phone.

> 🟡 **HUMAN TASK:** Install owner PWA on iPhone: open Safari, go to `https://owner.yourdomain.com` (the Cloudflare Tunnel hostname — works from anywhere). Tap the Share button → 'Add to Home Screen'. Open it — should look like a native app.

### 8.2 Raspberry Pi Setup
*Do this for each of the 4 units*

> 🟡 **HUMAN TASK:** Flash Raspberry Pi OS (64-bit, Desktop) to the microSD card using Raspberry Pi Imager. In Imager settings before flashing: set hostname (e.g. `kitchen-indian`), enable SSH, set username/password. Insert card and boot.

> 🟡 **HUMAN TASK:** SSH into the Pi or connect keyboard/monitor. Connect it to the hotel network switch via Cat6 cable. Disable Wi-Fi: `sudo nmcli radio wifi off`. Verify wired connection: `ip addr show eth0`.

> 🟡 **HUMAN TASK:** Set up Chromium kiosk mode. Create file `/etc/xdg/autostart/kiosk.desktop` with content:
> ```ini
> [Desktop Entry]
> Type=Application
> Name=Kiosk
> Exec=chromium-browser --noerrdialogs --disable-infobars --kiosk https://oms.yourdomain.com/kitchen?station=Indian
> ```
> Change the station parameter for each Pi: `Indian`, `Chinese`, `Tandoor`, `Continental`.
> Reboot: `sudo reboot`. Chromium should open full-screen to the kitchen display automatically.

> 🟡 **HUMAN TASK:** Test each Pi: power it off, wait 10 seconds, power it on. Chromium should boot to the kitchen display automatically within 60 seconds. No keyboard or mouse interaction needed.

### 8.3 Resilience and edge case hardening

---
#### 🤖 CURSOR PROMPT — Week 8: Connection Resilience

```
Add production-grade resilience to the system.

1. Waiter app — order retry queue:
   When POST /api/orders fails due to network error (not 4xx/5xx):
   - Store the pending order in a React ref (persists across renders)
   - Show a persistent banner: 'Order pending — will send when connection returns'
   - Every 5 seconds, if the order is pending, retry the POST
   - On success: clear the pending order, show success toast
   This means a waiter never loses an order due to a momentary Wi-Fi drop.

2. Kitchen display — SSE reconnection:
   Already implemented in Week 5 but verify:
   - EventSource closes → reconnect after 3 seconds
   - On reconnect: fetch GET /api/kitchen/active?station=X to reload
     any orders that arrived while disconnected
   - Show visual indicator: green dot = connected, red dot = reconnecting

3. Server — graceful shutdown:
   Handle SIGTERM signal: stop accepting new connections,
   finish in-flight requests, close DB connections, then exit.
   PM2 sends SIGTERM before restarting — this prevents lost orders during deploys.
```
---

> 🟡 **HUMAN TASK:** Stress test: simulate a dinner service. Have someone place 10 orders rapidly on the waiter app. Verify all 10 appear on the correct kitchen screens. Mark them all done. Check pgAdmin — all should be status 'done' with `completed_at` timestamps.

> 🟡 **HUMAN TASK:** Set up UptimeRobot: log in, add a new monitor, type HTTP(s), URL: `https://owner.yourdomain.com/api/health` (the tunnel hostname — UptimeRobot is external, so it reaches the box through the tunnel), check every 5 minutes. Add your phone number for SMS alerts. Note: this monitors internet-facing availability (box + internet + tunnel together). The in-building system has its own resilience and keeps running even if this alert fires due to an internet outage.

> 🟡 **HUMAN TASK:** Set up the hotel router UPS: connect the router and network switch to an Uninterruptible Power Supply. This prevents the system from going down during brief power outages. Cost: ~₹2,000–3,000 for a basic UPS.

### 8.4 Staff cheat sheet

> 🟡 **HUMAN TASK:** Write a one-page printed guide for staff. Three sections: Waiter App (how to take an order), Kitchen Screen (how to mark done), What to do if something is wrong (restart instructions, who to call). Print and laminate 2 copies.

> ✅ **WEEK 8 DELIVERABLE:** PWAs installed on all devices. All 4 Raspberry Pis booting to kiosk mode automatically. System survives a simulated dinner service. Monitoring active.

---

## 4. How to Use Cursor Effectively

You have limited Cursor credits. These rules will get you maximum output per dollar.

### 4.1 The golden rule

> ⚠️ Always paste the full tech stack reference (Section 1) at the start of every new Cursor session. Without it, Cursor will suggest Express instead of Fastify, Prisma instead of raw SQL, and Socket.io instead of SSE — all wrong choices for this project.

### 4.2 How to write good prompts

1. Be specific about file paths. Say `create server/src/routes/orders.ts` not `create an orders file`.
2. State your tech stack in every prompt. `Using Fastify v4, TypeScript, postgres npm package...`
3. Describe the exact shape of data. Paste the TypeScript interface or example JSON.
4. Tell Cursor what NOT to use. `Do not use Prisma. Do not use Socket.io. Do not use Express.`
5. One feature per prompt. Don't ask for the whole app in one go — break it into pieces.
6. End every prompt with: `After generating, tell me what commands to run to test this.`

### 4.3 When Cursor gives you broken code

1. Copy the exact error message from your terminal. Paste it into Cursor. Say: `I got this error. Fix it.`
2. Never try to fix errors yourself before asking Cursor — you don't have the context yet.
3. If Cursor can't fix something in 3 attempts, describe what you're trying to achieve from scratch.
4. If a file gets very long and Cursor loses context, ask it to refactor — split into smaller files.

### 4.4 Saving credits

- Use Cursor for code generation and error fixing only.
- Use regular Google search or the DigitalOcean tutorials for Linux server commands.
- Batch related features into one prompt instead of one prompt per function.
- If you just need to understand something, ask Claude at claude.ai (free) instead of Cursor.

---

## 5. Common Problems and Solutions

| Problem | Solution |
|---|---|
| **Kitchen screen not receiving orders** | Check the SSE connection: open browser devtools → Network tab → look for the `/api/kitchen/stream` request. Status should be 200 and 'pending'. If it's failing, check the server is running and CORS is configured. |
| **Waiter app shows CORS error** | The Fastify server's `@fastify/cors` is not configured for your domain. Add your domain to the origin list in `server/src/index.ts`. |
| **Orders not saving to database** | Check the `.env` file has correct DB credentials. Check PostgreSQL is running: `systemctl status postgresql`. Check pgAdmin can connect. |
| **PM2 server not starting on reboot** | Run `pm2 startup` on the server, copy the command it outputs, run that command. Then run `pm2 save`. |
| **Raspberry Pi not showing kitchen screen** | Check the `kiosk.desktop` file path and content. Check Chromium is installed: `which chromium-browser`. Check the network cable is connected and `ping oms.yourdomain.com` works from the Pi (it should resolve to the local server's LAN IP). |
| **Deploy script can't reach the server** | The mini-PC must be on the LAN and SSH-enabled. Check `ping 192.168.1.50` and `ssh youruser@192.168.1.50` work from your laptop. Confirm the DHCP reservation kept the IP the same, and that `DEPLOY_HOST` is set. |
| **`oms.yourdomain.com` won't resolve on a phone or Pi** | The device must be on the hotel LAN. Check the Cloudflare A record points to the box's LAN IP and is set to DNS-only (grey cloud). On the device, `ping oms.yourdomain.com` should return the LAN IP (e.g. 192.168.1.50). |
| **Owner can't open the dashboard remotely** | This is the Cloudflare Tunnel. Check `cloudflared` is running on the box: `systemctl status cloudflared`. Check the hotel internet (and 4G failover) is up — the tunnel needs it. The kitchen/waiter apps are unaffected by this. |
| **Certbot DNS-01 certificate fails** | Check the Cloudflare API token in `/root/.cloudflare.ini` has Zone:DNS:Edit permission for the right zone, and the file is `chmod 600`. The box needs internet during the challenge. |
| **PWA not installing on iPhone** | Must use Safari — Chrome on iOS cannot install PWAs. The site must be HTTPS. Make sure the `manifest.json` is correctly linked in `index.html`. |
| **SSE connection drops every 30s** | This is normal — the 30-second heartbeat ping keeps it alive but some proxies still kill it. The EventSource auto-reconnect in the kitchen app handles this. If it's happening more frequently, check your Nginx `proxy_read_timeout` setting. |

---

## 6. Final Cost Summary

| Item | Cost |
|---|---|
| Local server mini-PC (Intel N100, 8GB, SSD) | One-time ~₹13,000 |
| UPS for router + switch + server | One-time ~₹2,500 |
| Domain name | ~₹1,000/year |
| Cloudflare (DNS + Tunnel) | Free |
| Let's Encrypt SSL | Free |
| GitHub | Free |
| UptimeRobot | Free |
| All software (React, Node, PostgreSQL, etc.) | Free |
| **TOTAL** | **~₹15,500 one-time + ~₹1,000/year** |

> You are building a production-grade, real-time, multi-screen hotel management system that runs on hardware you own, in the building, with no monthly cloud bill. The live ordering loop keeps working even when the internet doesn't. Every line of code is yours, zero vendor lock-in — and because the server address is a single config value, you can lift the whole thing to a cloud VPS later without touching the code.