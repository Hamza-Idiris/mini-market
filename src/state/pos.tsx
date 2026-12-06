import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import * as api from '@/lib/api';
import { clearStore, getAll, getMeta, put, putMany, setMeta } from '@/lib/db';
import type { Auth, CartLine, PaymentMethod, Product, Sale, Session, Settings, Unit } from '@/lib/types';
import { lineSubtotal, round3, toBase, uid, ymd } from '@/lib/utils';
import { SO } from '@/lib/so';
import { useToast } from '@/components/ui/toast';

export interface ResolvedLine { line: CartLine; product: Product; unit: Unit; subtotal: number; baseQty: number; maxQty: number }
export interface Stats { cash: number; mobile: number; count: number; expected: number }

interface Ctx {
  auth: Auth | null; login: (userId: string, pin: string) => Promise<void>; logout: () => void;
  products: Product[]; settings: Settings; loading: boolean; catalogMissing: boolean;
  lines: ResolvedLine[]; addToCart: (p: Product, unit?: string) => void; setQty: (key: string, qty: number) => number;
  changeUnit: (key: string, unit: string) => void; removeLine: (key: string) => void; clearCart: () => void;
  discount: number; discountCap: number; setDiscount: (c: number) => void; tendered: number; setTendered: (c: number) => void;
  totals: { items: number; subtotal: number; discount: number; total: number; change: number };
  online: boolean; pending: number; syncing: boolean; syncNow: () => void;
  sales: Sale[]; session: Session | null; stats: Stats; canSell: boolean;
  completeSale: (p: { method: PaymentMethod; received: number; reference?: string }) => Promise<Sale>;
  requestClose: () => Promise<void>;
  flash: { productId: string; t: number } | null; searchRef: RefObject<HTMLInputElement>;
}

export const DEFAULT_SETTINGS: Settings = { shopName: 'Suuq Baraka', shopAddress: '', shopPhone: '', currency: 'USD', maxDiscountPct: 10, paymentMethods: [{ id: 'cash', label: 'Kaash', kind: 'cash', needsRef: false }] };

const Context = createContext<Ctx>(null as unknown as Ctx);
export const usePOS = () => useContext(Context);

const unsynced = (s: Sale) => !s.synced && !s.syncError;
const unitOf = (p: Product, name: string) => p.units.find((u) => u.name === name) as Unit;

export function POSProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [auth, setAuthState] = useState<Auth | null>(() => api.getAuth());
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [catalogMissing, setCatalogMissing] = useState(false);
  const [cart, setCartState] = useState<CartLine[]>([]);
  const [discount, setDiscountState] = useState(0);
  const [tendered, setTendered] = useState(0);
  const [sales, setSales] = useState<Sale[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [flash, setFlash] = useState<{ productId: string; t: number } | null>(null);
  const [ready, setReady] = useState(false);

  const cartRef = useRef<CartLine[]>([]);
  const productsRef = useRef<Product[]>([]);
  const authRef = useRef<Auth | null>(auth);
  const sessionRef = useRef<Session | null>(null);
  const syncingRef = useRef(false);
  const busyRef = useRef(false);
  const lastFull = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const syncNowRef = useRef<() => void>(() => {});
  productsRef.current = products; authRef.current = auth; sessionRef.current = session;

  const setCart = (next: CartLine[]) => { cartRef.current = next; setCartState(next); };

  const doLogout = useCallback(() => {
    api.setAuth(null); setAuthState(null); authRef.current = null;
    setCart([]); setProducts([]); setSales([]); setSession(null); setReady(false); setTendered(0); setDiscountState(0);
  }, []);

  const login = useCallback(async (userId: string, pin: string) => {
    const a = await api.login(userId, pin);
    api.setAuth(a); authRef.current = a; setAuthState(a);
  }, []);

  // ---- Load local data when a cashier is signed in ----
  const uidKey = auth?.user.id;
  useEffect(() => {
    if (!uidKey) return;
    let dead = false;
    (async () => {
      setLoading(true);
      const [cat, st, saved, sess, all] = await Promise.all([
        getAll<Product>('catalog'), getMeta<Settings>('settings'),
        getMeta<{ lines: CartLine[]; discount: number }>('cart:' + uidKey), getMeta<Session>('session:' + uidKey), getAll<Sale>('sales'),
      ]);
      if (dead) return;
      setProducts(cat); productsRef.current = cat;
      if (st) setSettings(st);
      setSession(sess ?? null);
      setSales(all.filter((s) => s.cashierId === uidKey)); setPending(all.filter(unsynced).length);
      setCart((saved?.lines ?? []).filter((l) => cat.some((p) => p.id === l.productId && p.units.some((u) => u.name === l.unit))));
      setDiscountState(saved?.discount ?? 0);
      setReady(true); setLoading(cat.length === 0);
      lastFull.current = 0; syncNowRef.current();
    })();
    return () => { dead = true; };
  }, [uidKey]);

  useEffect(() => { if (ready && uidKey) setMeta('cart:' + uidKey, { lines: cart, discount }); }, [cart, discount, ready, uidKey]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 700); return () => clearTimeout(t); }, [flash]);

  // ---- Sync ----
  const syncNow = useCallback(async () => {
    const a = authRef.current;
    if (!a || syncingRef.current) return;
    if (a.user.role !== 'cashier') { // Supervisor: kaliya habaynta (magaca dukaanka, daabacaha)
      syncingRef.current = true;
      try { const c = await api.catalog(); setSettings(c.settings); setOnline(true); }
      catch (e) { if (e instanceof api.ApiError && e.status === 401) doLogout(); else setOnline(false); }
      finally { syncingRef.current = false; }
      return;
    }
    syncingRef.current = true; setSyncing(true);
    try {
      const up = await api.ping();
      setOnline(up);
      if (!up) { setLoading((l) => (productsRef.current.length === 0 ? false : l)); setCatalogMissing(productsRef.current.length === 0); return; }
      const all = await getAll<Sale>('sales');
      const queue = all.filter((s) => unsynced(s) && s.cashierId === a.user.id).sort((x, y) => x.createdAt - y.createdAt);
      let pushed = 0;
      for (const s of queue) {
        try { await api.postSale(s); await put('sales', { ...s, synced: true }); pushed++; }
        catch (e) {
          if (e instanceof api.ApiError) {
            if (e.status === 401) { doLogout(); return; }
            if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) { await put('sales', { ...s, syncError: e.message }); continue; }
          }
          break;
        }
      }
      const pc = await getMeta<string>('pendingClose:' + a.user.id);
      if (pc) { try { await api.closeRequest(pc); await setMeta('pendingClose:' + a.user.id, null); } catch { /* dib u day */ } }

      if (pushed > 0 || Date.now() - lastFull.current > 30_000) {
        lastFull.current = Date.now();
        try { const s = await api.session(); setSession(s); await setMeta('session:' + a.user.id, s); }
        catch (e) { if (e instanceof api.ApiError && e.status === 401) { doLogout(); return; } }
        try {
          const c = await api.catalog();
          const fresh = await getAll<Sale>('sales');
          const used = new Map<string, number>();
          fresh.filter(unsynced).forEach((s) => s.items.forEach((i) => used.set(i.productId, (used.get(i.productId) || 0) + i.baseQty)));
          const prods = c.products.map((p) => ({ ...p, stock: Math.max(0, round3(p.stock - (used.get(p.id) || 0))) }));
          await clearStore('catalog'); await putMany('catalog', prods);
          setProducts(prods); productsRef.current = prods; setSettings(c.settings); await setMeta('settings', c.settings);
          setCatalogMissing(false); setLoading(false);
        } catch (e) { if (e instanceof api.ApiError && e.status === 401) { doLogout(); return; } }
      }
      const fin = await getAll<Sale>('sales');
      setSales(fin.filter((s) => s.cashierId === a.user.id)); setPending(fin.filter(unsynced).length);
    } catch { setOnline(false); }
    finally { syncingRef.current = false; setSyncing(false); }
  }, [doLogout]);
  syncNowRef.current = syncNow;

  useEffect(() => {
    if (!uidKey) return;
    const t = setInterval(() => syncNowRef.current(), 12_000);
    const on = () => syncNowRef.current();
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { clearInterval(t); window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, [uidKey]);

  // ---- Cart ----
  const lines = useMemo<ResolvedLine[]>(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    const base: Omit<ResolvedLine, 'maxQty'>[] = [];
    for (const line of cart) {
      const product = map.get(line.productId);
      const unit = product?.units.find((u) => u.name === line.unit);
      if (product && unit) base.push({ line, product, unit, subtotal: lineSubtotal(unit.price, line.qty), baseQty: toBase(line.qty, unit.ratio) });
    }
    return base.map((r) => {
      const other = base.filter((o) => o.product.id === r.product.id && o.line.key !== r.line.key).reduce((s, o) => s + o.baseQty, 0);
      const max = (r.product.stock - other) / r.unit.ratio;
      return { ...r, maxQty: r.unit.decimal ? Math.max(0, Math.floor(max * 1000) / 1000) : Math.max(0, Math.floor(max + 1e-9)) };
    });
  }, [cart, products]);

  const addToCart = useCallback((p: Product, unitName?: string) => {
    const unit = p.units.find((u) => u.name === unitName) ?? p.units[0];
    const key = `${p.id}|${unit.name}`;
    const cur = cartRef.current;
    if (p.stock <= 0) { toast(`${p.name}: ${SO.outOfStock}`, 'error'); return; }
    const used = cur.filter((l) => l.productId === p.id).reduce((s, l) => s + toBase(l.qty, unitOf(p, l.unit).ratio), 0);
    if (used + unit.ratio > p.stock + 1e-9) { toast(`${SO.stockShort}: ${p.name}`, 'warning'); return; }
    const ex = cur.find((l) => l.key === key);
    setCart(ex ? cur.map((l) => (l.key === key ? { ...l, qty: round3(l.qty + 1) } : l)) : [...cur, { key, productId: p.id, unit: unit.name, qty: 1 }]);
    setFlash({ productId: p.id, t: Date.now() });
  }, [toast]);

  const setQty = useCallback((key: string, qty: number) => {
    const r = lines.find((x) => x.line.key === key);
    if (!r) return 0;
    const min = r.unit.decimal ? 0.001 : 1;
    let q = r.unit.decimal ? round3(qty) : Math.floor(qty);
    if (q < min) q = min;
    if (q > r.maxQty) { q = Math.max(min, r.maxQty); toast(`${SO.stockShort} (${r.maxQty} ${r.unit.name})`, 'warning'); }
    setCart(cartRef.current.map((l) => (l.key === key ? { ...l, qty: q } : l)));
    return q;
  }, [lines, toast]);

  const changeUnit = useCallback((key: string, unitName: string) => {
    const cur = cartRef.current;
    const line = cur.find((l) => l.key === key);
    if (!line || line.unit === unitName) return;
    const p = productsRef.current.find((x) => x.id === line.productId);
    const unit = p?.units.find((u) => u.name === unitName);
    if (!p || !unit) return;
    const newKey = `${p.id}|${unitName}`;
    const others = cur.filter((l) => l.key !== key && l.key !== newKey && l.productId === p.id).reduce((s, l) => s + toBase(l.qty, unitOf(p, l.unit).ratio), 0);
    const merged = (cur.find((l) => l.key === newKey)?.qty ?? 0) + (unit.decimal ? line.qty : Math.max(1, Math.round(line.qty)));
    let q = unit.decimal ? merged : Math.floor(merged);
    const max = unit.decimal ? Math.floor(((p.stock - others) / unit.ratio) * 1000) / 1000 : Math.floor((p.stock - others) / unit.ratio + 1e-9);
    if (q > max) { q = max; toast(SO.stockShort, 'warning'); }
    const rest = cur.filter((l) => l.key !== key && l.key !== newKey);
    const idx = cur.findIndex((l) => l.key === key);
    const next = q > 0 ? [...rest.slice(0, idx), { key: newKey, productId: p.id, unit: unitName, qty: q }, ...rest.slice(idx)] : rest;
    setCart(next);
  }, [toast]);

  const removeLine = useCallback((key: string) => setCart(cartRef.current.filter((l) => l.key !== key)), []);
  const clearCart = useCallback(() => { setCart([]); setDiscountState(0); setTendered(0); }, []);

  const subtotal = lines.reduce((s, r) => s + r.subtotal, 0);
  const discountCap = Math.floor((subtotal * settings.maxDiscountPct) / 100);
  const effDiscount = Math.min(discount, discountCap);
  const total = subtotal - effDiscount;
  const totals = { items: lines.length, subtotal, discount: effDiscount, total, change: Math.max(0, tendered - total) };
  const setDiscount = useCallback((c: number) => setDiscountState(Math.max(0, c)), []);

  // ---- Session + stats ----
  const stats = useMemo<Stats>(() => {
    const mine = sales.filter((s) => session && s.sessionId === session.id);
    const cash = mine.filter((s) => s.method === 'cash').reduce((a, s) => a + s.total, 0);
    const mobile = mine.filter((s) => s.method !== 'cash').reduce((a, s) => a + s.total, 0);
    return { cash, mobile, count: mine.length, expected: (session?.openingCash ?? 0) + cash };
  }, [sales, session]);
  const canSell = !!session && session.status === 'open';

  const completeSale = useCallback(async ({ method, received, reference }: { method: PaymentMethod; received: number; reference?: string }) => {
    const a = authRef.current; const sess = sessionRef.current;
    if (!a || !sess || sess.status !== 'open') throw new Error('Sanduuqa ma furna.');
    if (busyRef.current) throw new Error('busy');
    if (lines.length === 0 || total <= 0) throw new Error('Gaarigu waa madhan yahay.');
    if (method.kind === 'cash' ? received < total : received !== total) throw new Error('Lacagta la bixiyay kuma filna.');
    busyRef.current = true;
    try {
      let deviceId = await getMeta<string>('deviceId');
      if (!deviceId) { deviceId = uid().replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase(); await setMeta('deviceId', deviceId); }
      const counter = ((await getMeta<number>('receiptCounter')) || 0) + 1;
      await setMeta('receiptCounter', counter);
      const now = Date.now();
      const sale: Sale = {
        id: uid(), receiptNo: `R${ymd(now)}-${a.user.code}-${deviceId}-${String(counter).padStart(4, '0')}`, createdAt: now,
        cashierId: a.user.id, cashierName: a.user.name, sessionId: sess.id,
        items: lines.map((r) => ({ productId: r.product.id, name: r.product.name, unit: r.unit.name, ratio: r.unit.ratio, unitPrice: r.unit.price, qty: r.line.qty, baseQty: r.baseQty, subtotal: r.subtotal })),
        subtotal, discount: effDiscount, total, method: method.id, methodLabel: method.label, received,
        change: method.kind === 'cash' ? received - total : 0, reference, synced: false,
      };
      await put('sales', sale);
      const used = new Map<string, number>();
      sale.items.forEach((i) => used.set(i.productId, (used.get(i.productId) || 0) + i.baseQty));
      const prods = productsRef.current.map((p) => (used.has(p.id) ? { ...p, stock: Math.max(0, round3(p.stock - (used.get(p.id) as number))) } : p));
      await putMany('catalog', prods);
      setProducts(prods); productsRef.current = prods;
      setSales((s) => [...s, sale]); setPending((n) => n + 1);
      clearCart();
      setTimeout(() => syncNowRef.current(), 50);
      return sale;
    } finally { busyRef.current = false; }
  }, [lines, total, subtotal, effDiscount, clearCart]);

  const requestClose = useCallback(async () => {
    const a = authRef.current; const s = sessionRef.current;
    if (!a || !s) return;
    const next: Session = { ...s, status: 'closing_requested' };
    setSession(next); await setMeta('session:' + a.user.id, next);
    try { await api.closeRequest(s.id); }
    catch (e) { if (e instanceof api.ApiError) throw e; await setMeta('pendingClose:' + a.user.id, s.id); }
  }, []);

  const value: Ctx = {
    auth, login, logout: doLogout, products, settings, loading, catalogMissing,
    lines, addToCart, setQty, changeUnit, removeLine, clearCart,
    discount: effDiscount, discountCap, setDiscount, tendered, setTendered, totals,
    online, pending, syncing, syncNow: () => void syncNow(), sales, session, stats, canSell, completeSale, requestClose, flash, searchRef,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
