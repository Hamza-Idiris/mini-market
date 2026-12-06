// Database dhabta ah (SQLite). Faylka: server/data/pos.sqlite (ama DATA_DIR).
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
export const BACKUP_DIR = process.env.BACKUP_DIR || path.join(DATA, 'backups');
export const DB_FILE = path.join(DATA, 'pos.sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('cashier','supervisor')),
  active INTEGER NOT NULL DEFAULT 1, salt TEXT NOT NULL, pin_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'kale', emoji TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL UNIQUE, barcode TEXT NOT NULL UNIQUE, base_unit TEXT NOT NULL, stock REAL NOT NULL DEFAULT 0, low_stock REAL NOT NULL DEFAULT 0,
  quick INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, cost_price INTEGER NOT NULL DEFAULT 0, units TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, cashier_id TEXT NOT NULL REFERENCES users(id), cashier_name TEXT NOT NULL, started_at INTEGER NOT NULL,
  opening_cash INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('open','closing_requested','closed')), close_requested_at INTEGER, closed_at INTEGER,
  counted_cash INTEGER, expected_cash INTEGER, difference INTEGER, approved_by TEXT, close_note TEXT);
CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', credit_limit INTEGER NOT NULL DEFAULT 0,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY, receipt_no TEXT NOT NULL, created_at INTEGER NOT NULL, received_at INTEGER NOT NULL,
  cashier_id TEXT NOT NULL REFERENCES users(id), cashier_name TEXT NOT NULL, session_id TEXT REFERENCES sessions(id),
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, method TEXT NOT NULL, method_label TEXT NOT NULL,
  received INTEGER NOT NULL, change INTEGER NOT NULL DEFAULT 0, reference TEXT, customer_id TEXT REFERENCES customers(id), customer_name TEXT, note TEXT,
  needs_review INTEGER NOT NULL DEFAULT 0, review_reasons TEXT, reviewed INTEGER NOT NULL DEFAULT 0, reviewed_by TEXT, reviewed_at INTEGER);
CREATE TABLE IF NOT EXISTS sale_items (id INTEGER PRIMARY KEY AUTOINCREMENT, sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE, product_id TEXT NOT NULL,
  name TEXT NOT NULL, unit TEXT NOT NULL, ratio REAL NOT NULL, unit_price INTEGER NOT NULL, qty REAL NOT NULL, base_qty REAL NOT NULL, subtotal INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), at INTEGER NOT NULL, type TEXT NOT NULL,
  amount INTEGER NOT NULL, balance_after INTEGER NOT NULL, sale_id TEXT, by TEXT, method TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS stock_log (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), at INTEGER NOT NULL, by TEXT, delta REAL NOT NULL, reason TEXT);
CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY, at INTEGER NOT NULL, user_id TEXT, user_name TEXT, action TEXT NOT NULL, detail TEXT);
CREATE INDEX IF NOT EXISTS ix_audit ON audit_log(action, at);
CREATE INDEX IF NOT EXISTS ix_sales_received ON sales(received_at);
CREATE INDEX IF NOT EXISTS ix_sales_session ON sales(session_id);
CREATE INDEX IF NOT EXISTS ix_sales_cashier ON sales(cashier_id, received_at);
CREATE INDEX IF NOT EXISTS ix_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS ix_ledger_customer ON ledger(customer_id, at);
CREATE INDEX IF NOT EXISTS ix_sessions_cashier ON sessions(cashier_id, status);
`;

export function openDb(file = DB_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

const bool = (v) => (v ? 1 : 0);
const J = (v) => JSON.stringify(v);

export const insertProduct = (db, p) =>
  db.prepare(`INSERT INTO products (id,name,category,emoji,sku,barcode,base_unit,stock,low_stock,quick,active,cost_price,units)
    VALUES (@id,@name,@category,@emoji,@sku,@barcode,@baseUnit,@stock,@lowStock,@quick,@active,@costPrice,@units)`)
    .run({ ...p, quick: bool(p.quick), active: bool(p.active !== false), costPrice: p.costPrice || 0, units: J(p.units) });

// Xogta bilowga ah (tijaabo) ama soo dejinta db.json-ka hore.
export function seedFromObject(db, d) {
  const tx = db.transaction(() => {
    for (const u of d.users) db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run(u.id, u.code, u.name, u.role, bool(u.active !== false), u.salt, u.pinHash);
    for (const [k, v] of Object.entries(d.settings)) db.prepare('INSERT INTO settings VALUES (?,?)').run(k, J(v));
    for (const p of d.products) insertProduct(db, p);
    for (const c of d.customers || []) db.prepare('INSERT INTO customers VALUES (?,?,?,?,?,?,?)').run(c.id, c.name, c.phone || '', c.creditLimit, c.balance, bool(c.active !== false), c.createdAt);
    for (const s of d.sessions || []) db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(s.id, s.cashierId, s.cashierName, s.startedAt, s.openingCash, s.status,
      s.closeRequestedAt ?? null, s.closedAt ?? null, s.countedCash ?? null, s.expectedCash ?? null, s.difference ?? null, s.approvedBy ?? null, s.closeNote ?? null);
    for (const s of d.sales || []) {
      db.prepare('INSERT INTO sales VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(s.id, s.receiptNo, s.createdAt, s.receivedAt || s.createdAt, s.cashierId, s.cashierName, s.sessionId ?? null,
        s.subtotal, s.discount || 0, s.total, s.method, s.methodLabel, s.received, s.change || 0, s.reference ?? null, s.customerId ?? null, s.customerName ?? null, s.note ?? null,
        bool(s.needsReview), s.reviewReasons ? J(s.reviewReasons) : null, bool(s.reviewed), s.reviewedBy ?? null, s.reviewedAt ?? null);
      for (const i of s.items) db.prepare('INSERT INTO sale_items (sale_id,product_id,name,unit,ratio,unit_price,qty,base_qty,subtotal) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(s.id, i.productId, i.name, i.unit, i.ratio, i.unitPrice, i.qty, i.baseQty, i.subtotal);
    }
    for (const l of d.ledger || []) db.prepare('INSERT INTO ledger VALUES (?,?,?,?,?,?,?,?,?,?)').run(l.id, l.customerId, l.at, l.type, l.amount, l.balanceAfter, l.saleId ?? null, l.by ?? null, l.method ?? null, l.note ?? null);
    for (const l of d.stockLog || []) db.prepare('INSERT INTO stock_log VALUES (?,?,?,?,?,?)').run(l.id, l.productId, l.at, l.by ?? null, l.delta, l.reason ?? null);
  });
  tx();
}
