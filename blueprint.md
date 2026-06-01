v2Blueprint
Hotel Order Management System — Project Blueprint (v2)

What You're Building
A real-time digital ordering system for a hotel/restaurant that replaces paper-based order taking. Four types of people use it: waiters, kitchen staff (per station), the hotel owner, and an administrator.

The Four Screens
1. Waiter App (Mobile)
The waiter opens this on a phone or tablet at the table. They:
* Select the table number
* Browse the menu organized by category (starters, mains, drinks, desserts etc.)
* Use a search bar to quickly find any item by name
* Tap items to add them, set quantity, and optionally add a note ("no onions", "extra spicy")
* Hit confirm to fire the order to the relevant kitchen station
* Can come back and edit/add to an existing order for the same table at any point during the sitting
Simple, fast, and usable by someone who isn't tech-savvy.

2. Kitchen Station Display (Monitor Screen)
Each kitchen station has its own dedicated screen — Chinese, Continental, Indian, Tandoor, etc. Each screen:
* Only shows orders relevant to that station in real time
* Displays table number, items, quantities, and any special notes
* Has a "Mark as Done" button per order
* Completed orders move to a done section or disappear to keep the screen clean
The chef at each station only ever sees what's relevant to them. No confusion, no clutter.

3. Owner View (Mobile)
Your dad opens this on his phone from anywhere — home, office, wherever. He can see:
* A live floor view showing which tables are occupied vs free at that moment
* Tapping any occupied table shows the full order history for that sitting — every item, which round it came in, and the exact timestamp
* A daily log of all orders across all tables
* A simple summary panel — total orders today, most ordered items, busiest hours
Read-only. He can see everything but change nothing.

4. Admin Panel (Any Device)
This is the control room of the whole system. From here:
* Manage the full menu — add new items, remove items, update descriptions
* Control prices — change the price of any item anytime
* Assign items to kitchen stations — decide that a new dish goes to the Indian station, or move an existing item to a different station
* Manage the table layout — add or remove table numbers as the hotel expands or venue changes
* Mark tables as cleared — officially close a table session once guests have left
Only one person (you, or your dad) has access to this. This is where all the setup and ongoing control lives.

The Core Flow
Waiter selects table → searches/browses menu → confirms order
            ↓
Order is automatically routed to the correct kitchen station display
  (Chinese items → Chinese station, Tandoor items → Tandoor station)
            ↓
Chef at that station sees it, prepares it, marks it as done
            ↓
Owner Dashboard reflects table status and order history in real time
            ↓
When guests leave → Admin or Waiter marks table as free

Key Behaviours to Note
* Real-time throughout — orders appear on kitchen screens within seconds, no refresh needed
* A table session runs from first order to when it's manually cleared — all rounds of ordering during that sitting are logged together with timestamps
* One item can only belong to one station — this is set in the Admin Panel, so routing is always clean and unambiguous
* The menu, prices, and station assignments are all live-editable from the Admin Panel without touching any code

What This Does NOT Do (Scope Boundary)
* No payment or billing
* No individual staff logins or accounts
* No inventory or stock tracking
* No customer-facing interface or QR self-ordering
All of these are potential future additions. For this summer, the four screens above are the complete, shippable product.

Hardware Stack
Waiter Side
Android smartphones (2–4 units, any mid-range device from 2020 onwards). Runs the waiter ordering PWA — installed directly to the home screen via browser, no Play Store required. Opens full screen with no browser bar, behaves like a native app.
Kitchen Side (×4 — one per station)
* Raspberry Pi 4 (4GB RAM) in a heatsink case
* 16GB microSD card + official USB-C power adapter
* 21–24" FHD matte finish monitor on a VESA wall mount
* Cat6 Ethernet cable (wired directly to network switch — no WiFi)
* Runs Chromium in kiosk mode, boots directly to the station's display on power-on
Local Server (the heart of the system)
A small always-on mini-PC (e.g. an Intel N100 mini-PC, 8GB RAM, with an SSD — one-time ~₹12,000–15,000) running Ubuntu 24.04, plugged into the network switch via Ethernet. This box runs everything: the Fastify API, PostgreSQL, Nginx, and the four built React apps. Because it lives on the same LAN as the waiter phones and kitchen displays, all live ordering traffic stays inside the building — the system keeps working even if the hotel's internet goes down. A mini-PC with an SSD is preferred over a Raspberry Pi here because the database lives on it and SD cards are prone to corruption. Connect it to the same UPS as the router and switch.
Owner Dashboard
iPhone (existing device). Runs the owner dashboard as a PWA — your dad visits the URL once in Safari, taps "Add to Home Screen," and it installs as a full screen app with its own icon. No App Store, no $99 developer account, no review process. The dashboard is password protected — a simple login screen gates access before any data is visible. Remote access from anywhere is provided by a Cloudflare Tunnel that securely exposes the local server to the internet for read-only viewing — on the hotel premises the dashboard is served directly over the LAN, and from outside it comes through the tunnel. If the hotel internet drops, only this remote view is affected; the kitchen and waiter apps keep running on the LAN.
Admin Panel
Any existing Windows laptop or desktop with a browser. No dedicated hardware needed.

Network Architecture
* Dedicated dual-band router (e.g. TP-Link Archer C6) — isolated network for the system, entirely separate from hotel guest WiFi
* 8-port Gigabit switch connected to the router — all 4 Raspberry Pi units and the local server box plug in via Ethernet for zero-dropout wired connections
* The local server box holds a fixed LAN IP (via a DHCP reservation on the router) and is reachable on the LAN at oms.yourdomain.com — a real domain whose DNS A record points at the box's private IP, so all in-building traffic resolves locally and never leaves the network
* Waiter Android phones connect via WiFi (5GHz band on the same router) and talk to the local server over the LAN
* Owner's iPhone accesses the dashboard from outside via a Cloudflare Tunnel running on the server box (mobile data or WiFi); on premises it uses the LAN directly
* Backup 4G dongle (Jio/Airtel) plugged into the router for internet failover — needed only for owner remote access and HTTPS certificate renewal, not for live in-building ordering

Tech Stack — Hotel Order Management System
Frontend (all four screens)
Framework: React 18 with TypeScript Build tool: Vite Styling: Tailwind CSS Routing: React Router v6 HTTP client: native fetch API (no Axios) Real-time client: native EventSource API (built into every browser, no library) PWA: Vite PWA plugin (vite-plugin-pwa) — generates Web App Manifest and service worker Package manager: npm Server address: every app reads the API base URL from a single Vite environment variable (VITE_API_BASE_URL) — the server location is never hardcoded, so switching between local and cloud is a one-line config change.
All four screens are separate React apps inside a monorepo. Each builds to a static folder that Nginx serves.

Backend
Runtime: Node.js v20 LTS Framework: Fastify v4 with TypeScript Real-time: Server-Sent Events (SSE) — native Node.js streams, no Socket.io Auth: JWT (@fastify/jwt) + bcrypt (bcryptjs) — hand-rolled, no auth library Database client: postgres npm package (not an ORM — raw SQL with type safety) Environment config: dotenv Process manager: PM2 (keeps server alive, restarts on crash, auto-starts on reboot)

Database
Engine: PostgreSQL 16 GUI (local dev): pgAdmin 4 Migrations: plain .sql files run in order — no migration framework, full control

Infrastructure
Server: Local mini-PC on the LAN (e.g. Intel N100, 8GB RAM, SSD — one-time ~₹12,000–15,000) OS: Ubuntu 24.04 LTS Reverse proxy: Nginx — routes /api/* to Fastify, all other paths to static React builds SSL: Let's Encrypt via Certbot using the DNS-01 challenge (Cloudflare DNS plugin) — issues a valid HTTPS certificate for oms.yourdomain.com even though it resolves to a private LAN IP, so the waiter PWA installs and runs locally over HTTPS; auto-renewing Remote access: Cloudflare Tunnel (cloudflared) — securely exposes the owner dashboard to the internet with no port-forwarding and no public server DNS: Cloudflare free tier — hosts the domain, the LAN A record, and the tunnel hostname Uptime monitoring: UptimeRobot free tier — pings the tunnel hostname every 5 minutes, SMS/email alert on downtime

Migration note: because the apps reach the server through a single configurable base URL (never a hardcoded address) and the database is plain PostgreSQL with ordered .sql migrations, the entire system can be lifted to a cloud VPS later with no code changes — provision the VPS, restore a pg_dump, and repoint DNS.

DevOps
Version control: Git + GitHub Deploy: a simple deploy.sh script run from the laptop — builds the four apps and rsyncs them to the local server box over the LAN, then restarts PM2 (no cloud CI/CD needed for a local box; GitHub Actions can be added later if migrating to a VPS) API testing: Postman Local DB inspection: pgAdmin

Hardware (as relevant to software config)
Waiter devices: Android phones — Chrome browser, React PWA installed to home screen via Add to Home Screen Kitchen displays: Raspberry Pi 4 running Raspberry Pi OS — Chromium browser in --kiosk mode, boots directly to station URL Owner device: iPhone — Safari browser, React PWA installed via Add to Home Screen Admin device: Any laptop/desktop browser — no install needed

Monorepo structure


/
|── apps/
│   ├── waiter/          React PWA
│   ├── kitchen/         React PWA
│   ├── owner/           React PWA
│   └── admin/           React SPA
|── server/              Fastify + Node.js
|── db/
│   └── migrations/      .sql files
└── infra/
    ├── nginx.conf
    ├── cloudflared/      tunnel config (owner remote access)
    └── deploy.sh         push build to local server over LAN

What is deliberately NOT used
* No Supabase, Firebase, or any BaaS
* No ORMs (no Prisma, no TypeORM) — raw SQL only
* No Socket.io — SSE handles all real-time
* No Redux or Zustand — React state + Context only
* No Express — Fastify only
* No Docker (unnecessary complexity for a single-box single-project deployment)
* No monthly cloud server bill — the server is a one-time mini-PC; the only recurring cost is the domain (~₹1,000/year). Cloudflare, the tunnel, SSL, and monitoring are all free

That's the complete picture. Paste this as a section called "Tech Stack" directly after the blueprint's hardware section and any AI you work with will have full context on every layer.




In One Line
"Designed and deployed a real-time restaurant order management system used in a live hotel, featuring a waiter ordering app, per-station kitchen displays, a live owner dashboard, and a full admin control panel — built and deployed over one summer."