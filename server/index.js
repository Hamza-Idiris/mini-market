// Server-ka maxalliga ah ee dukaanka (SQLite). Ogolaanshaha waxaa lagu ilaaliyaa dhinaca backend-ka.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeed } from './seed.js';
import { DATA, DB_FILE, openDb, seedFromObject } from './db.js';
import { EVERY_HOURS, KEEP, NAME_RE, listBackups, makeBackup, startAutoBackup } from './backup.js';
import { BACKUP_DIR } from './db.js';
import https from 'node:https';
import { DEFAULTS as PRINTER_DEFAULTS, buildJob, sendJob } from './print.js';
import { ensureCerts, lanIps } from './https.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const DIST = path.join(__dirname, '..', 'dist');
fs.mkdirSync(DATA, { recursive: true });

const SECRET_FILE = path.join(DATA, '.secret');
const secret = (() => {
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8');
  const s = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 }); return s;
})();
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const newSalt = () => crypto.randomBytes(12).toString('hex');

// ---------- Database ----------
const db = openDb();
const get = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

if (get('SELECT COUNT(*) n FROM users').n === 0) {
  const legacy = path.join(DATA, 'db.json'); // soo dejinta xogtii hore ee JSON
  if (fs.existsSync(legacy)) {
    const d = JSON.parse(fs.readFileSync(legacy, 'utf8'));
    seedFromObject(db, { ...d, users: d.users.map((u) => ({ ...u })), customers: d.customers, ledger: d.ledger, stockLog: d.stockLog });
    fs.renameSync(legacy, legacy + '.migrated'); console.log('db.json waxaa loo soo dejiyay SQLite.');
  } else { seedFromObject(db, createSeed(hashPin, newSalt)); console.log('Xogta tijaabada ah waa la abuuray.'); }
}

class HttpErr extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const E = (status, msg, code) => new HttpErr(status, msg, code);
const round3 = (n) => Math.round(n * 1000) / 1000;
const isMoney = (v) => Number.isInteger(v) && v >= 0;
const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
const day0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

const printerCfg = () => ({ ...PRINTER_DEFAULTS, ...(settings().printer || {}) });
const audit = (user, action, detail) => run('INSERT INTO audit_log VALUES (?,?,?,?,?,?)', crypto.randomUUID(), Date.now(), user.id, user.name, action, detail ?? null);

// ---------- Row mappers ----------
const settings = () => Object.fromEntries(all('SELECT key, value FROM settings').map((r) => [r.key, JSON.parse(r.value)]));
const prod = (r) => r && ({ id: r.id, name: r.name, category: r.category, emoji: r.emoji, sku: r.sku, barcode: r.barcode, baseUnit: r.base_unit, stock: r.stock,
  lowStock: r.low_stock, quick: !!r.quick, active: !!r.active, costPrice: r.cost_price, units: JSON.parse(r.units) });
const publicProduct = ({ costPrice, ...p }) => p; // qiimaha iibsashada ma gaaro kaashiyaha
const sess = (r) => r && ({ id: r.id, cashierId: r.cashier_id, cashierName: r.cashier_name, startedAt: r.started_at, openingCash: r.opening_cash, status: r.status,
  ...(r.closed_at ? { closedAt: r.closed_at, countedCash: r.counted_cash, expectedCash: r.expected_cash, difference: r.difference, approvedBy: r.approved_by, closeNote: r.close_note } : {}) });
const sessionStats = (s) => {
  const m = get(`SELECT COUNT(*) count, COALESCE(SUM(CASE WHEN method='cash' THEN total END),0) cash, COALESCE(SUM(CASE WHEN method!='cash' THEN total END),0) mobile FROM sales WHERE session_id=?`, s.id);
  return { ...s, cash: m.cash, mobile: m.mobile, count: m.count, expected: s.openingCash + m.cash };
};
const saleOf = (r) => r && ({ id: r.id, receiptNo: r.receipt_no, createdAt: r.created_at, receivedAt: r.received_at, cashierId: r.cashier_id, cashierName: r.cashier_name, sessionId: r.session_id,
  items: all('SELECT * FROM sale_items WHERE sale_id=? ORDER BY id', r.id).map((i) => ({ productId: i.product_id, name: i.name, unit: i.unit, ratio: i.ratio, unitPrice: i.unit_price, qty: i.qty, baseQty: i.base_qty, subtotal: i.subtotal })),
  subtotal: r.subtotal, discount: r.discount, total: r.total, method: r.method, methodLabel: r.method_label, received: r.received, change: r.change,
  ...(r.reference ? { reference: r.reference } : {}), ...(r.customer_id ? { customerId: r.customer_id, customerName: r.customer_name } : {}), ...(r.note ? { note: r.note } : {}),
  ...(r.method === 'credit' ? { balanceAfter: get('SELECT balance_after v FROM ledger WHERE sale_id=?', r.id)?.v } : {}),
  needsReview: !!r.needs_review, reviewReasons: r.review_reasons ? JSON.parse(r.review_reasons) : [], reviewed: !!r.reviewed });
const saleById = (id) => saleOf(get('SELECT * FROM sales WHERE id=?', id));
const cust = (r) => r && ({ id: r.id, name: r.name, phone: r.phone, creditLimit: r.credit_limit, balance: r.balance, active: !!r.active, createdAt: r.created_at });
const publicUser = (u) => ({ id: u.id, code: u.code, name: u.name, role: u.role, active: !!u.active });

const insertSale = (s) => {
  run(`INSERT INTO sales (id,receipt_no,created_at,received_at,cashier_id,cashier_name,session_id,subtotal,discount,total,method,method_label,received,change,reference,customer_id,customer_name,note,needs_review,review_reasons)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, s.id, s.receiptNo, s.createdAt, s.receivedAt, s.cashierId, s.cashierName, s.sessionId, s.subtotal, s.discount, s.total, s.method, s.methodLabel,
    s.received, s.change, s.reference ?? null, s.customerId ?? null, s.customerName ?? null, s.note ?? null, s.needsReview ? 1 : 0, s.reviewReasons?.length ? JSON.stringify(s.reviewReasons) : null);
  for (const i of s.items) run('INSERT INTO sale_items (sale_id,product_id,name,unit,ratio,unit_price,qty,base_qty,subtotal) VALUES (?,?,?,?,?,?,?,?,?)', s.id, i.productId, i.name, i.unit, i.ratio, i.unitPrice, i.qty, i.baseQty, i.subtotal);
};
const deductStock = (productId, baseQty) => run('UPDATE products SET stock = MAX(0, ROUND(stock - ?, 3)) WHERE id=?', baseQty, productId);
const ledgerAdd = (customerId, type, amount, balanceAfter, extra = {}) =>
  run('INSERT INTO ledger (id,customer_id,at,type,amount,balance_after,sale_id,by,method,note) VALUES (?,?,?,?,?,?,?,?,?,?)', crypto.randomUUID(), customerId, Date.now(), type, amount, balanceAfter, extra.saleId ?? null, extra.by ?? null, extra.method ?? null, extra.note ?? null);

// ---------- Token ----------
const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', secret).update(body).digest('base64url');
};
const verify = (tok) => {
  const [body, sig] = String(tok || '').split('.');
  if (!body || !sig) return null;
  const exp = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
};

const app = express();
app.use(express.json({ limit: '1mb' }));
const fail = (res, status, error, code) => res.status(status).json({ error, code });
// Hal wadiiqa: HttpErr -> jawaab habaysan; wax kale -> 500 (xogta ma lumin sababtoo ah transaction)
const h = (fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) {
    if (e instanceof HttpErr) return fail(res, e.status, e.message, e.code);
    console.error(e); fail(res, 500, 'Khalad server ah ayaa dhacay.', 'SERVER_ERROR');
  }
};
const auth = (req, res, next) => {
  const hd = req.headers.authorization || '';
  const p = verify(hd.startsWith('Bearer ') ? hd.slice(7) : '');
  const user = p && get('SELECT * FROM users WHERE id=? AND active=1', p.uid);
  if (!user) return fail(res, 401, 'Fadlan dib u gal.', 'UNAUTHENTICATED');
  req.user = user; next();
};
const need = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : fail(res, 403, 'Ma haysatid oggolaansho aad ku sameyso tallaabadan.', 'FORBIDDEN');
const sup = [auth, need('supervisor')];

app.get('/api/health', (_req, res) => res.json({ ok: true, time: Date.now() }));
app.get('/api/users', (_req, res) => res.json(all('SELECT * FROM users WHERE active=1').map(publicUser)));

const attempts = new Map();
app.post('/api/login', h((req, res) => {
  const { userId, pin } = req.body || {};
  const key = req.ip + ':' + userId;
  const a = attempts.get(key) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 5 * 60_000) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 5) throw E(429, 'Isku day badan. Sug 5 daqiiqo.', 'RATE_LIMIT');
  const u = get('SELECT * FROM users WHERE id=? AND active=1', String(userId));
  const ok = u && typeof pin === 'string' && crypto.timingSafeEqual(Buffer.from(hashPin(pin, u.salt)), Buffer.from(u.pin_hash));
  if (!ok) { a.n++; attempts.set(key, a); throw E(401, 'PIN-ka waa khalad.', 'BAD_PIN'); }
  attempts.delete(key);
  res.json({ token: sign({ uid: u.id, exp: Date.now() + 14 * 24 * 3600_000 }), user: { id: u.id, code: u.code, name: u.name, role: u.role } });
}));

app.get('/api/catalog', auth, need('cashier', 'supervisor'), h((_req, res) => {
  const { defaultOpeningCash, printer: _p, ...st } = settings();
  const pc = printerCfg();
  st.printer = { mode: pc.mode, autoPrint: pc.autoPrint, openDrawer: pc.openDrawer, paperWidth: pc.paperWidth };
  res.json({ settings: st, products: all('SELECT * FROM products WHERE active=1').map(prod).map(publicProduct), serverTime: Date.now() });
}));

// ---------- Cash register session ----------
app.get('/api/session', auth, need('cashier'), h((req, res) => {
  let s = get(`SELECT * FROM sessions WHERE cashier_id=? AND status!='closed' ORDER BY started_at DESC LIMIT 1`, req.user.id);
  if (!s) {
    const id = crypto.randomUUID();
    run(`INSERT INTO sessions (id,cashier_id,cashier_name,started_at,opening_cash,status) VALUES (?,?,?,?,?,'open')`, id, req.user.id, req.user.name, Date.now(), settings().defaultOpeningCash ?? 0);
    s = get('SELECT * FROM sessions WHERE id=?', id);
  }
  res.json(sess(s));
}));
app.post('/api/session/close-request', auth, need('cashier'), h((req, res) => {
  const s = get('SELECT * FROM sessions WHERE id=? AND cashier_id=?', String(req.body?.sessionId), req.user.id);
  if (!s) throw E(404, 'Shiftiga lama helin.', 'NOT_FOUND');
  if (s.status === 'open') run(`UPDATE sessions SET status='closing_requested', close_requested_at=? WHERE id=?`, Date.now(), s.id);
  res.json(sess(get('SELECT * FROM sessions WHERE id=?', s.id)));
}));

// ---------- Sales (idempotent + atomic) ----------
const postSale = db.transaction((user, b) => {
  if (typeof b.id !== 'string' || b.id.length < 8 || b.id.length > 64) throw E(422, 'Aqoonsiga iibka waa khalad.', 'BAD_ID');
  const existing = saleById(b.id);
  if (existing) return { status: 200, body: { ok: true, duplicate: true, sale: existing } }; // idempotency
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 200) throw E(422, 'Gaarigu waa madhan yahay.', 'NO_ITEMS');
  const st = settings();
  const method = st.paymentMethods.find((m) => m.id === b.method);
  if (!method) throw E(422, 'Habka lacag-bixinta lama aqoonsan.', 'BAD_METHOD');

  const reasons = []; const items = [];
  for (const it of b.items) {
    const p = prod(get('SELECT * FROM products WHERE id=?', String(it.productId)));
    const u = p && p.units.find((x) => x.name === it.unit); const qty = Number(it.qty);
    if (!p || !u || !(qty > 0) || qty > 100000) throw E(422, 'Badeeco ama unug aan sax ahayn.', 'BAD_ITEM');
    if (!u.decimal && !Number.isInteger(qty)) throw E(422, 'Tirada unugga waa inay tiro buuxda noqotaa.', 'BAD_QTY');
    if (u.price !== it.unitPrice) reasons.push(`Qiimaha ${p.name} wuu ka duwan yahay (${it.unitPrice} vs ${u.price})`);
    items.push({ productId: p.id, name: p.name, unit: u.name, ratio: u.ratio, unitPrice: u.price, qty, baseQty: round3(qty * u.ratio), subtotal: Math.round(u.price * qty) });
  }
  const subtotal = sum(items, (i) => i.subtotal);
  const cap = Math.floor((subtotal * st.maxDiscountPct) / 100);
  let discount = Math.max(0, Math.round(Number(b.discount) || 0));
  if (discount > cap) { reasons.push('Qiimo-dhimisku wuu ka badan yahay xadka'); discount = cap; }
  const total = subtotal - discount;
  const received = Math.round(Number(b.received) || 0);
  if (method.kind === 'cash' ? received < total : received !== total) throw E(422, 'Lacag-bixinta lama xaqiijin.', 'PAYMENT_NOT_CONFIRMED');
  if (method.needsRef && !String(b.reference || '').trim()) throw E(422, 'Tixraaca lacag-bixinta waa loo baahan yahay.', 'REF_REQUIRED');
  if (Math.round(Number(b.total)) !== total) reasons.push(`Wadarta macmiilku wuu ka duwan yahay (${b.total} vs ${total})`);

  for (const it of items) {
    const stock = get('SELECT stock FROM products WHERE id=?', it.productId).stock;
    if (stock < it.baseQty) reasons.push(`Kayd kuma filna ${it.name}`);
    deductStock(it.productId, it.baseQty);
  }
  const session = get('SELECT * FROM sessions WHERE id=? AND cashier_id=?', String(b.sessionId), user.id);
  if (!session) reasons.push('Shiftiga lama helin'); else if (session.status === 'closed') reasons.push('Shiftiga horay ayaa loo xidhay');

  insertSale({ id: b.id, receiptNo: String(b.receiptNo || '').slice(0, 40), createdAt: Number(b.createdAt) || Date.now(), receivedAt: Date.now(), cashierId: user.id, cashierName: user.name,
    sessionId: session ? session.id : null, items, subtotal, discount, total, method: method.id, methodLabel: method.label, received,
    change: method.kind === 'cash' ? received - total : 0, reference: String(b.reference || '').slice(0, 60) || undefined, needsReview: reasons.length > 0, reviewReasons: reasons });
  return { status: 201, body: { ok: true, sale: saleById(b.id) } };
});
app.post('/api/sales', auth, need('cashier'), h((req, res) => { const r = postSale(req.user, req.body || {}); res.status(r.status).json(r.body); }));
app.get('/api/sales/mine', auth, need('cashier'), h((req, res) =>
  res.json(all('SELECT * FROM sales WHERE cashier_id=? ORDER BY received_at DESC LIMIT 200', req.user.id).map(saleOf))));

// ---------- Supervisor: dashboard ----------
const PROFIT = `COALESCE(SUM(si.subtotal - ROUND(COALESCE(p.cost_price,0) * si.base_qty)),0)`;
app.get('/api/admin/summary', ...sup, h((_req, res) => {
  const t0 = day0();
  const t = get(`SELECT COUNT(*) count, COALESCE(SUM(total),0) revenue, COALESCE(SUM(discount),0) disc,
    COALESCE(SUM(CASE WHEN method='cash' THEN total END),0) cash, COALESCE(SUM(CASE WHEN method NOT IN ('cash','credit') THEN total END),0) mobile,
    COALESCE(SUM(CASE WHEN method='credit' THEN total END),0) credit FROM sales WHERE received_at>=?`, t0);
  const gross = get(`SELECT ${PROFIT} v FROM sale_items si JOIN sales s ON s.id=si.sale_id LEFT JOIN products p ON p.id=si.product_id WHERE s.received_at>=?`, t0).v;
  res.json({
    revenue: t.revenue, profit: Math.round(gross) - t.disc, count: t.count, cash: t.cash, mobile: t.mobile, credit: t.credit,
    receivables: get('SELECT COALESCE(SUM(balance),0) v FROM customers').v,
    openSessions: get(`SELECT COUNT(*) v FROM sessions WHERE status='open'`).v, closingRequests: get(`SELECT COUNT(*) v FROM sessions WHERE status='closing_requested'`).v,
    needsReview: get('SELECT COUNT(*) v FROM sales WHERE needs_review=1 AND reviewed=0').v,
    byCashier: all(`SELECT cashier_id id, cashier_name name, COUNT(*) count, SUM(total) total FROM sales WHERE received_at>=? AND method!='credit' GROUP BY cashier_id`, t0),
    byMethod: all(`SELECT method id, method_label label, COUNT(*) count, SUM(total) total FROM sales WHERE received_at>=? GROUP BY method ORDER BY total DESC`, t0),
    lowStock: all(`SELECT id, name, stock, low_stock lowStock, base_unit baseUnit FROM products WHERE active=1 AND stock<=low_stock ORDER BY stock LIMIT 20`),
  });
}));
app.get('/api/reports/profit', ...sup, h((_req, res) => {
  const gross = get(`SELECT ${PROFIT} v FROM sale_items si LEFT JOIN products p ON p.id=si.product_id`).v;
  const t = get('SELECT COALESCE(SUM(total),0) revenue, COALESCE(SUM(discount),0) disc FROM sales');
  res.json({ revenue: t.revenue, profit: Math.round(gross) - t.disc });
}));

// ---------- Shifts ----------
app.get('/api/admin/sessions', ...sup, h((_req, res) =>
  res.json(all('SELECT * FROM sessions ORDER BY started_at DESC LIMIT 100').map((r) => sessionStats(sess(r))))));
app.post('/api/admin/sessions/:id/close', ...sup, h((req, res) => {
  const row = get('SELECT * FROM sessions WHERE id=?', req.params.id);
  if (!row) throw E(404, 'Shiftiga lama helin.', 'NOT_FOUND');
  if (row.status === 'closed') throw E(409, 'Shiftigan horay ayaa loo xidhay.', 'ALREADY_CLOSED');
  const counted = req.body?.countedCash;
  if (!isMoney(counted)) throw E(422, 'Geli lacagta la tiray.', 'BAD_AMOUNT');
  const expected = sessionStats(sess(row)).expected;
  run(`UPDATE sessions SET status='closed', closed_at=?, counted_cash=?, expected_cash=?, difference=?, approved_by=?, close_note=? WHERE id=?`,
    Date.now(), counted, expected, counted - expected, req.user.id, String(req.body?.note || '').slice(0, 200), row.id);
  res.json(sessionStats(sess(get('SELECT * FROM sessions WHERE id=?', row.id))));
}));

// ---------- Products ----------
const cleanUnits = (units) => {
  if (!Array.isArray(units) || units.length < 1 || units.length > 6) return null;
  const names = new Set(); const out = [];
  for (const [i, u] of units.entries()) {
    const name = String(u?.name || '').trim().slice(0, 20); const ratio = Number(u?.ratio);
    if (!name || names.has(name.toLowerCase()) || !(ratio > 0) || !isMoney(u?.price)) return null;
    if (i === 0 && ratio !== 1) return null; // unugga ugu horreeya waa unugga aasaasiga ah
    names.add(name.toLowerCase());
    out.push({ name, ratio, price: u.price, ...(u.decimal ? { decimal: true } : {}) });
  }
  return out;
};
const productFields = (b, curId) => {
  const out = {};
  if ('name' in b) { const v = String(b.name || '').trim().slice(0, 80); if (!v) throw E(422, 'Magaca badeecada waa loo baahan yahay.', 'INVALID'); out.name = v; }
  if ('category' in b) out.category = String(b.category || 'kale').slice(0, 30);
  if ('emoji' in b) out.emoji = String(b.emoji || '📦').slice(0, 8);
  if ('lowStock' in b) { const v = Number(b.lowStock); if (!(v >= 0)) throw E(422, 'Xadka kayd-yar waa khalad.', 'INVALID'); out.low_stock = v; }
  if ('costPrice' in b) { if (!isMoney(b.costPrice)) throw E(422, 'Qiimaha iibsashada waa khalad.', 'INVALID'); out.cost_price = b.costPrice; }
  if ('quick' in b) out.quick = b.quick ? 1 : 0;
  if ('active' in b) out.active = b.active ? 1 : 0;
  for (const k of ['sku', 'barcode']) if (k in b) {
    const v = String(b[k] || '').trim().slice(0, 40); const label = k === 'sku' ? 'SKU' : 'Barcode';
    if (!v) throw E(422, `${label}-ka waa loo baahan yahay.`, 'INVALID');
    if (get(`SELECT id FROM products WHERE ${k}=? AND id!=?`, v, curId ?? '')) throw E(422, `${label}-kan horay ayaa loo isticmaalay.`, 'INVALID');
    out[k] = v;
  }
  if ('units' in b) { const u = cleanUnits(b.units); if (!u) throw E(422, 'Unugyada ama qiimayaasha waa khalad (unugga koowaad ratio = 1).', 'INVALID'); out.units = JSON.stringify(u); out.base_unit = u[0].name; }
  return out;
};
app.get('/api/admin/products', ...sup, h((_req, res) => res.json(all('SELECT * FROM products ORDER BY name').map(prod))));
app.post('/api/admin/products', ...sup, h((req, res) => {
  const b = { category: 'kale', emoji: '📦', ...(req.body || {}) };
  if (['name', 'sku', 'barcode', 'units', 'costPrice', 'lowStock'].some((k) => !(k in b))) throw E(422, 'Buuxi dhammaan meelaha loo baahan yahay.', 'MISSING');
  const stock = Number(b.stock || 0);
  if (!(stock >= 0)) throw E(422, 'Kaydka bilowga waa khalad.', 'INVALID');
  const id = 'p-' + crypto.randomBytes(5).toString('hex');
  db.transaction(() => {
    const f = productFields(b, null);
    run(`INSERT INTO products (id,name,category,emoji,sku,barcode,base_unit,stock,low_stock,quick,active,cost_price,units) VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      id, f.name, f.category, f.emoji, f.sku, f.barcode, f.base_unit, stock, f.low_stock, f.quick ?? 0, f.cost_price, f.units);
    if (stock > 0) run('INSERT INTO stock_log VALUES (?,?,?,?,?,?)', crypto.randomUUID(), id, Date.now(), req.user.id, stock, 'Kayd bilow');
  })();
  res.status(201).json(prod(get('SELECT * FROM products WHERE id=?', id)));
}));
app.put('/api/products/:id', ...sup, h((req, res) => {
  const p = get('SELECT id FROM products WHERE id=?', req.params.id);
  if (!p) throw E(404, 'Badeeco lama helin.', 'NOT_FOUND');
  const f = productFields(req.body || {}, p.id); const keys = Object.keys(f);
  if (keys.length) run(`UPDATE products SET ${keys.map((k) => `${k}=?`).join(', ')} WHERE id=?`, ...keys.map((k) => f[k]), p.id);
  res.json(prod(get('SELECT * FROM products WHERE id=?', p.id)));
}));
app.post('/api/stock-adjustments', ...sup, h((req, res) => {
  const p = get('SELECT * FROM products WHERE id=?', String(req.body?.productId));
  if (!p) throw E(404, 'Badeeco lama helin.', 'NOT_FOUND');
  const delta = Number(req.body.delta);
  if (!Number.isFinite(delta) || delta === 0) throw E(422, 'Geli tiro sax ah.', 'BAD_DELTA');
  const next = round3(p.stock + delta);
  if (next < 0) throw E(422, 'Kaydku ma noqon karo wax ka yar eber.', 'NEGATIVE_STOCK');
  db.transaction(() => {
    run('UPDATE products SET stock=? WHERE id=?', next, p.id);
    run('INSERT INTO stock_log VALUES (?,?,?,?,?,?)', crypto.randomUUID(), p.id, Date.now(), req.user.id, delta, String(req.body.reason || '').slice(0, 80));
  })();
  res.json(prod(get('SELECT * FROM products WHERE id=?', p.id)));
}));

// ---------- Customers + credit (amaadka waxaa maamula Supervisor-ka kaliya) ----------
app.get('/api/customers', ...sup, h((_req, res) => res.json(all('SELECT * FROM customers WHERE active=1 ORDER BY name').map(cust))));
app.post('/api/customers', ...sup, h((req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80); const limit = req.body?.creditLimit;
  if (!name) throw E(422, 'Magaca macmiilka waa loo baahan yahay.', 'INVALID');
  if (!isMoney(limit)) throw E(422, 'Xadka amaahda waa khalad.', 'INVALID');
  const id = 'c-' + crypto.randomBytes(5).toString('hex');
  run('INSERT INTO customers VALUES (?,?,?,?,0,1,?)', id, name, String(req.body?.phone || '').trim().slice(0, 30), limit, Date.now());
  res.status(201).json(cust(get('SELECT * FROM customers WHERE id=?', id)));
}));
app.put('/api/customers/:id', ...sup, h((req, res) => {
  const c = get('SELECT * FROM customers WHERE id=?', req.params.id);
  if (!c) throw E(404, 'Macmiil lama helin.', 'NOT_FOUND');
  const b = req.body || {}; let name = c.name, phone = c.phone, lim = c.credit_limit;
  if ('name' in b) { name = String(b.name || '').trim().slice(0, 80); if (!name) throw E(422, 'Magaca waa loo baahan yahay.', 'INVALID'); }
  if ('phone' in b) phone = String(b.phone || '').trim().slice(0, 30);
  if ('creditLimit' in b) { if (!isMoney(b.creditLimit)) throw E(422, 'Xadka amaahda waa khalad.', 'INVALID'); lim = b.creditLimit; }
  run('UPDATE customers SET name=?, phone=?, credit_limit=? WHERE id=?', name, phone, lim, c.id);
  res.json(cust(get('SELECT * FROM customers WHERE id=?', c.id)));
}));
app.get('/api/customers/:id/ledger', ...sup, h((req, res) =>
  res.json(all('SELECT * FROM ledger WHERE customer_id=? ORDER BY at DESC LIMIT 200', req.params.id).map((l) => ({
    id: l.id, at: l.at, type: l.type, amount: l.amount, balanceAfter: l.balance_after,
    note: l.note ?? undefined, method: l.method ?? undefined,
    saleId: l.sale_id ?? undefined, sale: l.sale_id ? saleById(l.sale_id) : undefined })))));

const creditSale = db.transaction((user, b) => {
  const id = typeof b.id === 'string' && b.id.length >= 8 && b.id.length <= 64 ? b.id : crypto.randomUUID();
  const dup = saleById(id);
  if (dup) return { status: 200, body: { ok: true, duplicate: true, sale: dup } };
  const c = get('SELECT * FROM customers WHERE id=? AND active=1', String(b.customerId));
  if (!c) throw E(404, 'Macmiil lama helin.', 'NOT_FOUND');
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 100) throw E(422, 'Dooro ugu yaraan hal badeeco.', 'NO_ITEMS');
  const used = new Map(); const items = [];
  for (const it of b.items) {
    const p = prod(get('SELECT * FROM products WHERE id=? AND active=1', String(it.productId)));
    const u = p && p.units.find((x) => x.name === it.unit); const qty = Number(it.qty);
    if (!p || !u || !(qty > 0) || qty > 100000 || (!u.decimal && !Number.isInteger(qty))) throw E(422, 'Badeeco, unug ama tiro aan sax ahayn.', 'BAD_ITEM');
    const baseQty = round3(qty * u.ratio); used.set(p.id, round3((used.get(p.id) || 0) + baseQty));
    items.push({ productId: p.id, name: p.name, unit: u.name, ratio: u.ratio, unitPrice: u.price, qty, baseQty, subtotal: Math.round(u.price * qty) });
  }
  for (const [pid, q] of used) { const p = get('SELECT name, stock FROM products WHERE id=?', pid); if (p.stock < q) throw E(422, `Kayd kuma filna: ${p.name}`, 'INSUFFICIENT_STOCK'); }
  const total = sum(items, (i) => i.subtotal);
  if (c.balance + total > c.credit_limit) throw E(422, 'Xadka amaahda macmiilkan ayaa la dhaafayaa.', 'LIMIT_EXCEEDED');
  for (const [pid, q] of used) deductStock(pid, q);
  const now = Date.now(); const note = String(b.note || '').slice(0, 200) || undefined;
  const seq = get('SELECT COUNT(*) n FROM sales').n + 1;
  insertSale({ id, receiptNo: `A${ymd(now)}-${String(seq).padStart(5, '0')}`, createdAt: now, receivedAt: now, cashierId: user.id, cashierName: user.name, sessionId: null, items, subtotal: total, discount: 0, total,
    method: 'credit', methodLabel: 'Amaah', received: 0, change: 0, customerId: c.id, customerName: c.name, note, needsReview: false, reviewReasons: [] });
  run('UPDATE customers SET balance = balance + ? WHERE id=?', total, c.id);
  ledgerAdd(c.id, 'credit_sale', total, c.balance + total, { saleId: id, by: user.id, note });
  return { status: 201, body: { ok: true, sale: saleById(id), customer: cust(get('SELECT * FROM customers WHERE id=?', c.id)) } };
});
app.post('/api/credit-sales', ...sup, h((req, res) => { const r = creditSale(req.user, req.body || {}); res.status(r.status).json(r.body); }));

const creditPay = db.transaction((user, b) => {
  const c = get('SELECT * FROM customers WHERE id=?', String(b.customerId));
  if (!c) throw E(404, 'Macmiil lama helin.', 'NOT_FOUND');
  if (!isMoney(b.amount) || b.amount <= 0) throw E(422, 'Geli lacag sax ah.', 'BAD_AMOUNT');
  if (b.amount > c.balance) throw E(422, 'Lacagta way ka badan tahay deynta macmiilka.', 'OVERPAY');
  run('UPDATE customers SET balance = balance - ? WHERE id=?', b.amount, c.id);
  ledgerAdd(c.id, 'payment', -b.amount, c.balance - b.amount, { by: user.id, method: String(b.method || 'cash').slice(0, 20), note: String(b.note || '').slice(0, 200) || undefined });
  return cust(get('SELECT * FROM customers WHERE id=?', c.id));
});
app.post('/api/credit-payments', ...sup, h((req, res) => res.status(201).json(creditPay(req.user, req.body || {}))));

// ---------- Sales review & report ----------
app.get('/api/admin/sales', ...sup, h((req, res) => {
  const lim = Math.min(Number(req.query.limit) || 500, 2000);
  const conds = [];
  const params = [];
  if (req.query.review === '1') {
    conds.push('needs_review=1 AND reviewed=0');
  } else if (req.query.review === 'reviewed') {
    conds.push('needs_review=1 AND reviewed=1');
  }
  if (req.query.from) {
    const t = Number(req.query.from) || Date.parse(`${req.query.from}T00:00:00`);
    if (Number.isFinite(t)) { conds.push('received_at >= ?'); params.push(t); }
  }
  if (req.query.to) {
    const t = Number(req.query.to) || Date.parse(`${req.query.to}T23:59:59.999`);
    if (Number.isFinite(t)) { conds.push('received_at <= ?'); params.push(t); }
  }
  if (req.query.cashierId) {
    conds.push('cashier_id = ?');
    params.push(String(req.query.cashierId));
  }
  if (req.query.methodId) {
    conds.push('method_id = ?');
    params.push(String(req.query.methodId));
  }
  if (req.query.q) {
    const q = `%${String(req.query.q).trim()}%`;
    conds.push('(receipt_no LIKE ? OR cashier_name LIKE ? OR customer_name LIKE ? OR reference LIKE ?)');
    params.push(q, q, q, q);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  res.json(all(`SELECT * FROM sales ${where} ORDER BY received_at DESC LIMIT ?`, ...params, lim).map(saleOf));
}));
app.post('/api/admin/sales/:id/review', ...sup, h((req, res) => {
  if (!get('SELECT id FROM sales WHERE id=?', req.params.id)) throw E(404, 'Iib lama helin.', 'NOT_FOUND');
  run('UPDATE sales SET reviewed=1, reviewed_by=?, reviewed_at=? WHERE id=?', req.user.id, Date.now(), req.params.id);
  res.json(saleById(req.params.id));
}));

// ---------- Users ----------
app.get('/api/admin/users', ...sup, h((_req, res) => res.json(all('SELECT * FROM users ORDER BY role DESC, code').map(publicUser))));
app.post('/api/admin/users', ...sup, h((req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 60); const pin = String(req.body?.pin || '');
  if (!name) throw E(422, 'Magaca waa loo baahan yahay.', 'INVALID');
  if (!/^\d{4}$/.test(pin)) throw E(422, 'PIN-ku waa inuu ahaadaa 4 lambar.', 'INVALID');
  const n = get(`SELECT COUNT(*) n FROM users WHERE role='cashier'`).n + 1; const salt = newSalt();
  const id = 'u-' + crypto.randomBytes(4).toString('hex');
  run(`INSERT INTO users VALUES (?,?,?,'cashier',1,?,?)`, id, 'C' + String(n).padStart(2, '0'), name, salt, hashPin(pin, salt));
  res.status(201).json(publicUser(get('SELECT * FROM users WHERE id=?', id)));
}));
app.put('/api/admin/users/:id', ...sup, h((req, res) => {
  const u = get('SELECT * FROM users WHERE id=?', req.params.id);
  if (!u) throw E(404, 'Isticmaale lama helin.', 'NOT_FOUND');
  const b = req.body || {}; let { active, name, salt, pin_hash } = u;
  if ('active' in b) { if (u.id === req.user.id && !b.active) throw E(422, 'Naftaada ma hakin kartid.', 'SELF'); active = b.active ? 1 : 0; }
  if ('name' in b) { name = String(b.name || '').trim().slice(0, 60); if (!name) throw E(422, 'Magaca waa loo baahan yahay.', 'INVALID'); }
  if ('pin' in b) { if (!/^\d{4}$/.test(String(b.pin))) throw E(422, 'PIN-ku waa inuu ahaadaa 4 lambar.', 'INVALID'); salt = newSalt(); pin_hash = hashPin(String(b.pin), salt); }
  run('UPDATE users SET active=?, name=?, salt=?, pin_hash=? WHERE id=?', active, name, salt, pin_hash, u.id);
  res.json(publicUser(get('SELECT * FROM users WHERE id=?', u.id)));
}));

// ---------- Printer + cash drawer ----------
const validPrinter = (b, cur) => {
  const o = { ...cur };
  if ('mode' in b) { if (!['off', 'network', 'system'].includes(b.mode)) throw E(422, 'Habka daabacaha waa khalad.', 'INVALID'); o.mode = b.mode; }
  if ('host' in b) { const v = String(b.host || '').trim(); if (v && !/^[A-Za-z0-9.\-]{1,100}$/.test(v)) throw E(422, 'Cinwaanka daabacaha waa khalad.', 'INVALID'); o.host = v; }
  if ('port' in b) { const v = Number(b.port); if (!Number.isInteger(v) || v < 1 || v > 65535) throw E(422, 'Port-ku waa khalad.', 'INVALID'); o.port = v; }
  if ('name' in b) { const v = String(b.name || '').trim(); if (v && !/^[\w .()\-]{1,100}$/.test(v)) throw E(422, 'Magaca daabacaha waa khalad.', 'INVALID'); o.name = v; }
  if ('paperWidth' in b) { if (![58, 80].includes(Number(b.paperWidth))) throw E(422, 'Ballaarka warqadda waa 58 ama 80.', 'INVALID'); o.paperWidth = Number(b.paperWidth); }
  if ('autoPrint' in b) o.autoPrint = !!b.autoPrint;
  if ('openDrawer' in b) o.openDrawer = !!b.openDrawer;
  if (o.mode === 'network' && !o.host) throw E(422, 'Geli IP-ga daabacaha.', 'INVALID');
  if (o.mode === 'system' && !o.name) throw E(422, 'Geli magaca daabacaha nidaamka.', 'INVALID');
  return o;
};
app.get('/api/admin/printer', ...sup, h((_req, res) => res.json(printerCfg())));
app.put('/api/admin/printer', ...sup, h((req, res) => {
  const cfg = validPrinter(req.body || {}, printerCfg());
  run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'printer', JSON.stringify(cfg));
  res.json(cfg);
}));
const doPrint = async (user, lines, drawer, ref) => {
  const cfg = printerCfg();
  if (cfg.mode === 'off') throw E(409, 'Daabacaha toos ah lama habayn.', 'PRINTER_OFF');
  if (drawer) audit(user, 'drawer', ref || (lines.length ? 'rasiid' : 'gacan'));
  try { await sendJob(buildJob(lines, { drawer }), cfg); } catch (e) { throw E(502, e.message || 'Daabacaha ma shaqeynayo.', 'PRINT_FAILED'); }
};
app.post('/api/print', auth, need('cashier', 'supervisor'), h(async (req, res) => {
  const { lines, drawer, ref } = req.body || {};
  if (!Array.isArray(lines) || lines.length > 300 || lines.some((l) => typeof l !== 'string' || l.length > 80)) throw E(422, 'Qoraalka daabacaadda waa khalad.', 'INVALID');
  if (req.user.role === 'cashier' && !lines.length) throw E(403, 'Kaashiyuhu ma furi karo sanduuqa iyada oo aan wax la daabacin.', 'FORBIDDEN');
  await doPrint(req.user, lines, !!drawer && printerCfg().openDrawer, String(ref || '').slice(0, 40));
  res.json({ ok: true });
}));
app.post('/api/admin/printer/test', ...sup, h(async (req, res) => {
  const w = printerCfg().paperWidth === 58 ? 32 : 40;
  await doPrint(req.user, ['='.repeat(w), 'TIJAABO DAABACAAD'.padStart(Math.floor((w + 17) / 2)), '='.repeat(w), 'Haddii aad tan aragto, daabacaha waa sax.', `Ballaarka: ${printerCfg().paperWidth}mm`, new Date().toLocaleString()], false);
  res.json({ ok: true });
}));
app.post('/api/admin/printer/drawer', ...sup, h(async (req, res) => { await doPrint(req.user, [], true, 'gacan'); res.json({ ok: true }); }));
app.get('/api/admin/audit', ...sup, h((req, res) =>
  res.json(all('SELECT at, user_name userName, action, detail FROM audit_log WHERE action=? ORDER BY at DESC LIMIT 20', String(req.query.action || 'drawer')))));

// ---------- Backups ----------
app.get('/api/admin/backups', ...sup, h((_req, res) => res.json({ dir: BACKUP_DIR, everyHours: EVERY_HOURS, keep: KEEP, backups: listBackups() })));
app.post('/api/admin/backups', ...sup, h(async (_req, res) => {
  try { res.status(201).json(await makeBackup(db, 'manual')); } catch (e) { throw E(500, e.message || 'Backup wuu fashilmay.', 'BACKUP_FAILED'); }
}));
app.get('/api/admin/backups/:name', ...sup, h((req, res) => {
  const name = req.params.name;
  const file = path.join(BACKUP_DIR, name);
  if (!NAME_RE.test(name) || !fs.existsSync(file)) throw E(404, 'Faylka lama helin.', 'NOT_FOUND');
  res.download(file, name);
}));

// ---------- HTTPS: rakibaadda shahaadada ----------
const useHttps = process.argv.includes('--https') || process.env.HTTPS === '1';
const httpsPort = Number(process.env.HTTPS_PORT) || 3443;
const caPath = path.join(DATA, 'certs', 'ca.pem');
app.get('/pos-root-ca.crt', (_req, res) => {
  if (!fs.existsSync(caPath)) return res.status(404).type('text').send('HTTPS lama shaqeysiin. Ku bilow: npm run start:https');
  res.download(caPath, 'pos-root-ca.crt');
});
app.get('/install-cert', (req, res) => {
  const host = (req.headers.host || '').split(':')[0];
  res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rakib shahaadada</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:0 auto;padding:20px;color:#0f172a}a.b{display:block;background:#059669;color:#fff;text-decoration:none;padding:14px;border-radius:12px;text-align:center;font-weight:700;margin:16px 0}code{background:#f1f5f9;padding:2px 6px;border-radius:6px}li{margin:6px 0}</style>
<h1>Rakib shahaadada amniga (HTTPS)</h1>
<p>Hal mar oo aalad kasta, si app-ka POS loogu furo si ammaan ah oo uu u shaqeyn karo offline. <b>Kaliya aaladaha dukaankaaga ku rakib.</b></p>
<a class="b" href="/pos-root-ca.crt">1. Soo deji shahaadada (pos-root-ca.crt)</a>
<ol><li><b>Android:</b> Settings, Security, Encryption &amp; credentials, Install a certificate, <i>CA certificate</i>, dooro faylka.</li>
<li><b>iPhone/iPad:</b> fur faylka, Settings, Profile Downloaded, Install. Kadibna Settings, General, About, Certificate Trust Settings, daar kalsoonida.</li>
<li><b>Windows:</b> laba-guji faylka, Install Certificate, Local Machine, "Trusted Root Certification Authorities".</li>
<li><b>macOS:</b> laba-guji faylka, Keychain Access, geli "Always Trust".</li>
<li>Kadib, ku fur: <code>https://${host}:${httpsPort}</code> (dib u bilow browser-ka).</li></ol>
<p>${useHttps ? 'HTTPS waa shaqeynayaa.' : '<b>Digniin:</b> server-ka lagu bilaabin HTTPS. Ku bilow <code>npm run start:https</code>.'}</p>`);
});

app.use('/api', (_req, res) => fail(res, 404, 'Jid lama helin.', 'NOT_FOUND'));

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.type('text').send('Server-ku wuu shaqeynayaa. Ku run "npm run build" si app-ka loo helo.'));
}

startAutoBackup(db);
const server = app.listen(PORT, '0.0.0.0', () => console.log(`POS server: http://localhost:${PORT}  (database: ${DB_FILE})`));
let secure = null;
if (useHttps) {
  try {
    const c = ensureCerts();
    secure = https.createServer({ key: c.key, cert: c.cert }, app).listen(httpsPort, '0.0.0.0', () => {
      console.log(`HTTPS:       https://localhost:${httpsPort}`);
      for (const ip of lanIps()) console.log(`             https://${ip}:${httpsPort}   (rakib shahaadada: http://${ip}:${PORT}/install-cert)`);
    });
  } catch (e) { console.error('HTTPS wuu fashilmay:', e.message); }
}
const shutdown = () => { secure?.close(); server.close(() => { try { db.close(); } catch { /* */ } process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
