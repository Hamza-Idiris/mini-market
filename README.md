# Mini Market - Cashier POS + Supervisor Management

React + TypeScript + Tailwind + Lucide (frontend) - Express + SQLite (backend). The entire UI is in Somali.

## Installation (one-time)
You need Node.js 18 or higher (nodejs.org). Then, inside the project folder:

    npm install
    npm run build
    npm start

Open: `http://localhost:3001` (other devices on the network: `http://<server-ip>:3001`)  
On subsequent days: just run `npm start`.

Test PINs: Cashier Axmed = `1234`, Faadumo = `2345`, Supervisor (Maxamuud Xasan) = `9999`.  
**Change these PINs** (`Supervisor -> Nidaam -> PIN`) before using in a real store.

## Database
- File: `server/data/pos.sqlite` (SQLite, WAL). Every sale is a transaction: either completely saved or not at all (no lost stock).
- Duplicate sales with the same ID are saved only once (idempotent), even if sent 3 times simultaneously.
- If you previously had `server/data/db.json` (older version), it will be imported automatically on first run.
- Sample data (35 products) is generated from `server/seed.js` only when the database is empty.
  To start with real data: stop the server, delete `server/data/pos.sqlite*`, then remove the sample products in `seed.js` or add your own products via `Supervisor -> Badeeco`.

## Backups
- **Automatic:** when the server starts and every 6 hours (`BACKUP_EVERY_HOURS`), a copy is created in `server/data/backups/`.
  The last 40 backups are kept (`BACKUP_KEEP`). Every backup is verified (`quick_check`) before being accepted.
- **Manual:** `Supervisor -> Nidaam -> "Samee backup hadda"`, or via terminal: `npm run backup`.
- **Download:** on the same page, click `"Soo deji"` to save a copy to a USB drive or another computer. **Do this at least once a month.**
- **Restore:** stop the server, then run `npm run restore -- pos-YYYYMMDD-HHMMSS-auto.sqlite`.
  The current database is backed up (`pos.sqlite.before-restore-...`) before replacing. Corrupted files are rejected.
- To store backups elsewhere (e.g. USB): `BACKUP_DIR=E:\pos-backups npm start`.

## Environment Variables
`PORT` (`3001`), `HTTPS_PORT` (`3443`), `HTTPS_HOSTS`, `DATA_DIR`, `BACKUP_DIR`, `BACKUP_EVERY_HOURS` (`6`), `BACKUP_KEEP` (`40`).

## Development
    npm run server     # API (port 3001)
    npm run dev        # Vite (port 5173, /api is proxied)

## Permissions
The backend protects: `/api/admin/*`, `/api/customers`, `/api/credit-*`, `/api/products`, `/api/stock-adjustments`
as Supervisor-only (cashiers receive `403`). Cost prices are not sent to the cashier. The server recalculates prices and totals for every sale.

## Theme (Light / Dark)
Use the sun/moon button at the top (or `Maamulka -> Muuqaalka`): Light, Dark, or System. Each device remembers its choice.

## Thermal Printing & Cash Drawer
`Supervisor -> Nidaam -> "Daabacaha iyo Sanduuqa Lacagta"`:
1. **Network printer (LAN/WiFi):** enter the printer IP and port `9100` (usually). Find the IP from the printer's self-test page.
2. **USB printer:** connect to the server computer, choose `"Daabacaha nidaamka"`, and enter the printer name.
   Windows: share the printer with that exact name. Linux/macOS: CUPS name (`lpstat -p`).
3. Choose paper width (58/80mm), `"Daabac si toos ah"` (auto-print), and `"Fur sanduuqa lacagta"` (open cash drawer), then **Kaydi** (Save) and **Tijaabi daabacaadda** (Test print).
- **Cash drawer** must be connected to the printer (RJ11/RJ12 port on the printer); the printer opens it when a cash sale is completed.
- Open drawer without a sale: Supervisor only (logged under `"Furitaannadii ugu dambeeyay"`).
- If the printer fails, the app falls back to standard browser printing (nothing is lost).
- Receipts: sale, credit (with customer signature), and debt payment. All support Print + PDF.

## HTTPS (required for PWA and full offline support on LAN devices)
1. Start the server: `npm run start:https` (generates a self-signed certificate; HTTPS port `3443`, HTTP `3001` as before).
2. On each device (tablet/phone/computer): open `http://<server-ip>:3001/install-cert`, download the certificate, and install it as instructed on the page (one-time).
3. Then use `https://<server-ip>:3443`.
- Certificates are stored in `server/data/certs/`. **Do not share `ca-key.pem`** — only install the CA on your store's devices.
- If the server IP changes, the certificate is renewed when the server restarts (each device will continue trusting the existing CA).
- Extra hostnames: `HTTPS_HOSTS=pos.local,192.168.1.10 npm run start:https`.

## Browser Printing
If no direct thermal printer is configured: standard 80mm browser printing is used (OS driver).
