# FreshMart SmartShop POS

An offline-ready Supermarket Point of Sale (POS), Multi-Branch Inventory, Procurement, Accounting, and KRA eTIMS Fiscal Receipt platform built with **React**, **Express**, **TypeScript**, and **SQLite** (`node:sqlite`).

**Developed by Clinton Weisei** · Tel: `+254792505624`

---

## Key Features

- **Fast Register & Retail/Wholesale Checkout**
  - Compact auto-filling product grid with live category filtering, item counts, SKU/barcode search, and **Retail / Wholesale** pricing toggle.
  - Camera & hardware barcode/QR scanner, weighed items (`Kg`), pack-size units, coupons/discounts, split payments, parked carts, and cash drawer denomination tracking.
  - Live **80mm Thermal Receipt** sidebar preview and instant full-height **A4 Tax Invoice** preview with solid emerald-green and orange styling, QR code, round corporate seal, and signature block.
- **Persistent Cumulative Sales Ledger**
  - Every sale atomically accumulates into SQLite (`pos_meta.salesTotals`) across Cash, M-Pesa, Card, Bank, and Credit channels, tracking all-time gross, refunds, net sales, and today's totals.
  - Idempotent offline retry protection prevents duplicate charges or double-counting during reconnect syncs, and refunds of past-day receipts preserve today's totals accurately.
- **Verified Digital Receipts & Official PDFs**
  - Every receipt generates an HMAC-SHA256 signed verification token and scannable QR link (`/r/:txId?t=...`) plus downloadable PDF (`/r/:txId/pdf`).
  - Includes a built-in customer receipt verification portal and issue/complaint reporting flow with tamper detection.
- **Multi-Branch Back Office**
  - **11-tab full-width navigation**: Register, Customers & Debtors, Inventory (with batch expiry & stocktakes), Accounting (journals, P&L, reconciliation), Suppliers & GRNs, Stock Transfers, Barcode/QR Labels, Sales History & Partial Refunds, Staff (clock-in, schedules, commissions), Reports (Z-Report, CSV & emerald PDF exports), and Settings (backups, restore, security audit log).
- **M-Pesa Daraja & KRA eTIMS Ready**
  - Server-side Lipa na M-Pesa STK Push integration (with callback handling, transaction query, and validation script).
  - Configurable KRA eTIMS VSCU/OSCU invoice signing endpoints.
- **Offline-First PWA**
  - Service worker app shell, `localStorage` fallback cache, and automatic offline sync queue for uninterrupted checkout when connectivity drops.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 18, Tailwind CSS, Lucide Icons, Chart.js, `html5-qrcode`, `qrcode-generator` |
| Backend | Node.js (>= 22.5), Express 4, TypeScript (`tsx`) |
| Database | Embedded SQLite via Node's built-in `node:sqlite` (`DatabaseSync`) |
| Build Tooling | Vite 8, esbuild |
| Deployment | Render Blueprint (`render.yaml`) |

---

## Project Structure

```text
.
├── app.js                 # Main React POS application
├── components/            # Modular POS & back-office UI components
├── utils/                 # Storage, tax, QR, offline sync, and catalog helpers
├── public/                # Served static assets, PWA manifest, sw.js & smartshop.bundle.js
├── server.ts              # Express API, M-Pesa, eTIMS, digital receipt PDF & static server
├── server/posEngine.ts    # SQLite schema, atomic transactions, HMAC verification & sales ledger
├── scripts/               # Utility scripts (Daraja env validation)
├── render.yaml            # Render.com Blueprint deployment config
└── .env.example           # Environment variable template (no secrets)
```

---

## Getting Started Locally

### Prerequisites
- **Node.js 22.5+** (recommended: Node 22.14+ LTS for unflagged `node:sqlite`)
- **npm**

### Installation

```bash
npm install
cp .env.example .env
```

Edit `.env` with your configuration (all M-Pesa and eTIMS keys are optional for local demo/cash mode).

### Running in Development

```bash
npm run dev
```

Open `http://localhost:3000`.

### Production Build & Start

```bash
npm run build
npm start
```

### Other Useful Scripts

- `npm run lint` — Type-check TypeScript (`tsc --noEmit`)
- `npm run mpesa:validate` — Validate Safaricom Daraja M-Pesa environment variables

---

## Environment Variables

See `.env.example` for the full list:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Prod | Set to `production` when deployed |
| `PORT` | Auto | Provided automatically by Render / host (defaults to `3000`) |
| `RECEIPT_SIGNING_SECRET` | Recommended | HMAC-SHA256 secret for digital receipt verification (auto-generated on Render via `render.yaml`) |
| `DATA_DIR` | Optional | Directory for SQLite ledger and backups (defaults to `./data`; set to `/var/data` with a Render Persistent Disk) |
| `MPESA_SHORTCODE` | Optional | M-Pesa Paybill / Store / HO shortcode |
| `MPESA_STORE_NUMBER` | Optional | Store/HO number for Buy Goods Till STK Push |
| `MPESA_TILL_NUMBER` | Optional | Buy Goods Till number (`PartyB`) |
| `MPESA_MERCHANT_NAME` | Optional | Store name shown on M-Pesa prompts |
| `MPESA_CONSUMER_KEY` | Optional | Safaricom Daraja API Consumer Key |
| `MPESA_CONSUMER_SECRET` | Optional | Safaricom Daraja API Consumer Secret |
| `MPESA_PASSKEY` | Optional | Lipa na M-Pesa Online Passkey |
| `ETIMS_VSCU_URL` | Optional | KRA eTIMS VSCU/OSCU gateway URL |
| `ETIMS_CMC_KEY` | Optional | KRA eTIMS Communication Key |

> **Security Note:** Never commit `.env` or `data/` (which contains `pos-ledger.sqlite` and local backups) to GitHub. Both are excluded in `.gitignore`.

---

## Deploying to Render.com

GitHub Pages cannot run the Express/SQLite backend required for staff authentication, and its shared `github.io` domain cannot be used for device-bound fingerprint credentials. Do not use the GitHub Pages URL to sign in. Deploy the Blueprint below and use the resulting Render service URL on the phone and workstation.

1. Push this repository to **GitHub**.
2. Go to [render.com](https://render.com) → **New → Blueprint** and select your repository.
3. Render automatically reads `render.yaml` (`npm install && npm run build`, `npm start`, health check `/api/health`).
4. In the service's **Environment** tab, paste your `.env` values for M-Pesa/eTIMS if you use live integrations (`RECEIPT_SIGNING_SECRET` is auto-generated, and `APP_URL` is handled automatically via `RENDER_EXTERNAL_URL`).
5. **Recommended for production data:** Attach a Render **Persistent Disk** (e.g., mount path `/var/data`) and set `DATA_DIR=/var/data` so your SQLite database, sales totals, and backups persist across redeploys.

---

## Author

**Clinton Weisei**  
Developer of FreshMart SmartShop POS  
Phone: `+254792505624`  
Email: `clintonweisei03@gmail.com`

---

`***System Developed by clinton weisei***`
