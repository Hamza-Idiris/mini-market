import { useMemo, useState } from 'react';
import {
  AlertTriangle, BarChart3, Calendar, Clock, Download, FileSpreadsheet,
  Filter, Package, Printer, Receipt, RotateCcw, Search,
} from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import { usePOS } from '@/state/pos';
import { downloadPdf, receiptLines } from '@/lib/receipt';
import { usePrint } from '@/lib/usePrint';
import type { Sale } from '@/lib/types';
import { cn, fmt, fmtDate, fmtTime } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, Spinner, useLoad } from './common';

type S = Sale & { reviewReasons?: string[]; reviewed?: boolean; customerName?: string };
type UserRow = { id: string; name: string; role: string; active: boolean };
type Preset = 'today' | 'yesterday' | '7d' | 'month' | 'all' | 'custom';

function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function presetRange(p: Preset): { from: string; to: string } {
  const now = new Date();
  const today = localDateStr(now);
  if (p === 'today') return { from: today, to: today };
  if (p === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const ys = localDateStr(y);
    return { from: ys, to: ys };
  }
  if (p === '7d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: localDateStr(d), to: today };
  }
  if (p === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: localDateStr(d), to: today };
  }
  return { from: '', to: '' };
}

export function SalesReview({ onChanged }: { onChanged: () => void }) {
  const { settings } = usePOS();
  const toast = useToast();
  const print = usePrint();

  const [preset, setPreset] = useState<Preset>('today');
  const [from, setFrom] = useState(() => presetRange('today').from);
  const [to, setTo] = useState(() => presetRange('today').to);
  const [cashierId, setCashierId] = useState('');
  const [methodId, setMethodId] = useState('');
  const [review, setReview] = useState<'all' | '1' | 'reviewed'>('all');
  const [q, setQ] = useState('');
  const [prodPick, setProdPick] = useState('__top_rev__');
  const [qtyPick, setQtyPick] = useState('__top_qty__');
  const [cashierPick, setCashierPick] = useState('__top__');
  const [methodPick, setMethodPick] = useState('__top__');
  const [prodQ, setProdQ] = useState('');
  const [prodSort, setProdSort] = useState<'rev_desc' | 'rev_asc' | 'qty_desc' | 'qty_asc'>('rev_desc');
  const [view, setView] = useState<'list' | 'summary' | 'products'>('list');
  const [sel, setSel] = useState<S | null>(null);

  const queryUrl = useMemo(() => {
    const sp = new URLSearchParams({ limit: '1500' });
    if (from) sp.set('from', from);
    if (to) sp.set('to', to);
    if (cashierId) sp.set('cashierId', cashierId);
    if (methodId) sp.set('methodId', methodId);
    if (review !== 'all') sp.set('review', review);
    if (q.trim()) sp.set('q', q.trim());
    return `/admin/sales?${sp.toString()}`;
  }, [from, to, cashierId, methodId, review, q]);

  const { data, error, loading, reload } = useLoad<S[]>(queryUrl, 20_000);
  const users = useLoad<UserRow[]>('/admin/users');

  const applyPreset = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') {
      const r = presetRange(p);
      setFrom(r.from);
      setTo(r.to);
    }
  };

  const resetFilters = () => {
    applyPreset('today');
    setCashierId('');
    setMethodId('');
    setReview('all');
    setQ('');
  };

  const rows = useMemo(() => {
    const list = data ?? [];
    const fromMs = from ? Date.parse(`${from}T00:00:00`) : 0;
    const toMs = to ? Date.parse(`${to}T23:59:59.999`) : 0;
    const ql = q.trim().toLowerCase();
    return list.filter((s) => {
      if (fromMs && s.createdAt < fromMs) return false;
      if (toMs && s.createdAt > toMs) return false;
      if (cashierId && s.cashierId !== cashierId) return false;
      if (methodId && s.method !== methodId) return false;
      if (review === '1' && !(s.needsReview && !s.reviewed)) return false;
      if (review === 'reviewed' && !(s.needsReview && s.reviewed)) return false;
      if (ql) {
        const hay = `${s.receiptNo} ${s.cashierName} ${s.customerName || ''} ${s.reference || ''} ${s.methodLabel}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [data, from, to, cashierId, methodId, review, q]);

  const stats = useMemo(() => {
    let total = 0;
    let discount = 0;
    let itemsCount = 0;
    let cashTotal = 0;
    let nonCashTotal = 0;
    const byMethod = new Map<string, { label: string; count: number; total: number }>();
    const byCashier = new Map<string, { id: string; name: string; count: number; total: number; items: number }>();
    const byProduct = new Map<string, { name: string; qty: number; total: number }>();
    const byHour = new Map<number, { hour: number; count: number; total: number }>();

    for (const s of rows) {
      total += s.total;
      discount += s.discount || 0;
      if (s.method === 'cash') cashTotal += s.total;
      else nonCashTotal += s.total;

      const m = byMethod.get(s.method) ?? { label: s.methodLabel, count: 0, total: 0 };
      m.count += 1;
      m.total += s.total;
      byMethod.set(s.method, m);

      const c = byCashier.get(s.cashierId) ?? { id: s.cashierId, name: s.cashierName, count: 0, total: 0, items: 0 };
      c.count += 1;
      c.total += s.total;
      byCashier.set(s.cashierId, c);

      const hr = new Date(s.createdAt).getHours();
      const h = byHour.get(hr) ?? { hour: hr, count: 0, total: 0 };
      h.count += 1;
      h.total += s.total;
      byHour.set(hr, h);

      for (const it of s.items) {
        itemsCount += it.qty;
        c.items += it.qty;
        const p = byProduct.get(it.productId) ?? { name: it.name, qty: 0, total: 0 };
        p.qty += it.qty;
        p.total += it.subtotal;
        byProduct.set(it.productId, p);
      }
    }

    const allProducts = [...byProduct.values()];
    const topProducts = [...allProducts].sort((a, b) => b.total - a.total).slice(0, 15);
    const topByQty = [...allProducts].sort((a, b) => b.qty - a.qty).slice(0, 15);
    const lowestProduct = [...allProducts].sort((a, b) => a.total - b.total)[0];

    const allCashiers = [...byCashier.values()];
    if (!cashierId && users.data) {
      for (const u of users.data) {
        if (u.active && !byCashier.has(u.id)) {
          allCashiers.push({ id: u.id, name: u.name, count: 0, total: 0, items: 0 });
        }
      }
    }

    return {
      count: rows.length,
      total,
      avg: rows.length ? Math.round(total / rows.length) : 0,
      discount,
      itemsCount,
      cashTotal,
      nonCashTotal,
      methods: [...byMethod.values()].sort((a, b) => b.total - a.total),
      cashiers: allCashiers.sort((a, b) => b.total - a.total),
      hours: [...byHour.values()].sort((a, b) => b.total - a.total),
      allProducts,
      topProducts,
      topByQty,
      lowestProduct,
    };
  }, [rows, cashierId, users.data]);

  const exportCsv = () => {
    if (!rows.length) return;
    const esc = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Rasiid', 'Taariikh', 'Waqti', 'Kaashiye', 'Habka', 'Tixraac', 'Macmiil', 'Alaab', 'Qiimo-dhimis', 'Wadarta', 'Xaaladda'];
    const lines = rows.map((s) => [
      s.receiptNo,
      fmtDate(s.createdAt),
      fmtTime(s.createdAt),
      s.cashierName,
      s.methodLabel,
      s.reference || '',
      s.customerName || '',
      s.items.reduce((a, b) => a + b.qty, 0),
      (s.discount / 100).toFixed(2),
      (s.total / 100).toFixed(2),
      s.needsReview ? (s.reviewed ? 'La eegay' : 'Dib u eeg') : 'Caadi',
    ].map(esc).join(','));
    const csv = '\uFEFF' + [header.map(esc).join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warbixinta-iibka-${from || 'all'}-${to || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mark = async (s: S) => {
    try {
      await call(`/admin/sales/${s.id}/review`, 'POST');
      toast('Iibka waa la calaamadeeyay.', 'success');
      setSel(null);
      void reload();
      onChanged();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const presets: { id: Preset; label: string }[] = [
    { id: 'today', label: 'Maanta' },
    { id: 'yesterday', label: 'Shalay' },
    { id: '7d', label: '7 Maalmood' },
    { id: 'month', label: 'Bishan' },
    { id: 'all', label: 'Dhammaan' },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Warbixinta Iibabka</h1>
          <p className="text-sm text-muted">Shaandhee taariikh, kaashiye, habka lacag-bixinta, oo arag wadarta iyo faahfaahinta.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={view === 'list' ? 'default' : 'outline'} size="sm" onClick={() => setView('list')}>
            <Receipt className="h-4 w-4" />Liiska ({stats.count})
          </Button>
          <Button variant={view === 'summary' ? 'default' : 'outline'} size="sm" onClick={() => setView('summary')}>
            <BarChart3 className="h-4 w-4" />Soo-koobid
          </Button>
          <Button variant={view === 'products' ? 'default' : 'outline'} size="sm" onClick={() => setView('products')}>
            <Package className="h-4 w-4" />Badeecooyinka ({stats.allProducts.length})
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!rows.length}>
            <FileSpreadsheet className="h-4 w-4" />Soo deji CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Calendar className="h-3.5 w-3.5" />Muddada:</span>
          {presets.map((p) => (
            <Button key={p.id} variant={preset === p.id ? 'default' : 'outline'} size="sm" onClick={() => applyPreset(p.id)}>
              {p.label}
            </Button>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset('custom'); }}
              aria-label="Laga bilaabo" className="h-9 rounded-xl border border-line bg-card px-2.5 text-xs font-medium" />
            <span className="text-xs text-muted">-</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset('custom'); }}
              aria-label="Ilaa" className="h-9 rounded-xl border border-line bg-card px-2.5 text-xs font-medium" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Raadi rasiid, kaashiye, macmiil, tixraac..."
              className="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-3 text-sm focus:border-primary focus:outline-none" />
          </div>
          <select value={cashierId} onChange={(e) => setCashierId(e.target.value)} aria-label="Kaashiyaha"
            className="h-10 rounded-xl border border-line bg-card px-3 text-sm font-medium">
            <option value="">Kaashiye: Dhammaan</option>
            {(users.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <select value={methodId} onChange={(e) => setMethodId(e.target.value)} aria-label="Habka lacag-bixinta"
            className="h-10 rounded-xl border border-line bg-card px-3 text-sm font-medium">
            <option value="">Lacag-bixin: Dhammaan</option>
            {settings.paymentMethods.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
            <option value="credit">Amaah</option>
          </select>
          <div className="flex gap-2">
            <select value={review} onChange={(e) => setReview(e.target.value as 'all' | '1' | 'reviewed')} aria-label="Xaaladda"
              className="h-10 flex-1 rounded-xl border border-line bg-card px-3 text-sm font-medium">
              <option value="all">Xaalad: Dhammaan</option>
              <option value="1">Dib-u-eegis u baahan</option>
              <option value="reviewed">La eegay</option>
            </select>
            <Button variant="outline" size="sm" className="h-10 px-3" onClick={resetFilters} title="Nadiifi shaandhada">
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {/* KPI Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-sm font-semibold text-muted">Wadarta Iibka</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-ink">{fmt(stats.total)}</p>
          <p className="mt-1 text-sm text-muted">{stats.count} iib</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold text-muted">Celceliska Iibka</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums">{fmt(stats.avg)}</p>
          <p className="mt-1 text-sm text-muted">{stats.itemsCount} shay la iibiyay</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold text-muted">Kaash vs Kale</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">{fmt(stats.cashTotal)}</p>
          <p className="mt-1 text-sm text-muted">Mobile/Amaah: {fmt(stats.nonCashTotal)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold text-muted">Qiimo-dhimis</p>
          <p className="mt-2 text-3xl font-extrabold tabular-nums">{fmt(stats.discount)}</p>
          <p className="mt-1 text-sm text-muted">Wadarta la dhimay</p>
        </Card>
      </div>

      {/* Payment Method Breakdown Cards */}
      <div>
        <h2 className="mb-2 text-sm font-bold text-muted">Lacagaha Soo Galay (Habka Lacag-bixinta)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[...settings.paymentMethods, { id: 'credit', label: 'Amaah' }].map((pm) => {
            const found = stats.methods.find((m) => m.label === pm.label);
            return (
              <Card key={pm.id} className="p-4">
                <p className="text-xs font-semibold text-muted">{pm.label}</p>
                <p className="mt-1 text-xl font-extrabold tabular-nums">{fmt(found?.total ?? 0)}</p>
                <p className="mt-0.5 text-xs text-muted">{found?.count ?? 0} iib</p>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Interactive Analytics Cards (Filterable) */}
      {rows.length > 0 && (() => {
        const pickedProd = prodPick === '__top_rev__' ? stats.topProducts[0]
          : prodPick === '__low_rev__' ? stats.lowestProduct
          : stats.allProducts.find((p) => p.name === prodPick);
        const pickedQty = qtyPick === '__top_qty__' ? stats.topByQty[0]
          : qtyPick === '__low_qty__' ? [...stats.allProducts].sort((a, b) => a.qty - b.qty)[0]
          : stats.allProducts.find((p) => p.name === qtyPick);
        const pickedCashier = cashierPick === '__top__' ? stats.cashiers[0]
          : cashierPick === '__low__' ? stats.cashiers[stats.cashiers.length - 1]
          : stats.cashiers.find((c) => c.id === cashierPick);
        const pickedMethod = methodPick === '__top__' ? stats.methods[0]
          : methodPick === '__low__' ? stats.methods[stats.methods.length - 1]
          : stats.methods.find((m) => m.label === methodPick);

        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">Badeecada (Lacagta)</p>
                <select value={prodPick} onChange={(e) => setProdPick(e.target.value)} aria-label="Dooro badeeco"
                  className="max-w-[140px] rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium">
                  <option value="__top_rev__">Ugu badan</option>
                  <option value="__low_rev__">Ugu yar</option>
                  {stats.topProducts.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <p className="mt-1.5 truncate text-base font-bold">{pickedProd?.name ?? '-'}</p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums text-primary-ink">
                {pickedProd ? `${fmt(pickedProd.total)} · ${pickedProd.qty} xabbo` : '-'}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">Badeecada (Tirada)</p>
                <select value={qtyPick} onChange={(e) => setQtyPick(e.target.value)} aria-label="Dooro badeeco tirada"
                  className="max-w-[140px] rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium">
                  <option value="__top_qty__">Ugu badan</option>
                  <option value="__low_qty__">Ugu yar</option>
                  {stats.topByQty.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <p className="mt-1.5 truncate text-base font-bold">{pickedQty?.name ?? '-'}</p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums text-primary-ink">
                {pickedQty ? `${pickedQty.qty} xabbo · ${fmt(pickedQty.total)}` : '-'}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">Kaashiyaha</p>
                <select value={cashierPick} onChange={(e) => setCashierPick(e.target.value)} aria-label="Dooro kaashiye"
                  className="max-w-[140px] rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium">
                  <option value="__top__">Ugu badan</option>
                  <option value="__low__">Ugu yar</option>
                  {stats.cashiers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <p className="mt-1.5 truncate text-base font-bold">{pickedCashier?.name ?? '-'}</p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums">
                {pickedCashier ? `${fmt(pickedCashier.total)} · ${pickedCashier.count} iib` : '-'}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">Habka Lacag-bixinta</p>
                <select value={methodPick} onChange={(e) => setMethodPick(e.target.value)} aria-label="Dooro habka"
                  className="max-w-[140px] rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium">
                  <option value="__top__">Ugu badan</option>
                  <option value="__low__">Ugu yar</option>
                  {stats.methods.map((m) => <option key={m.label} value={m.label}>{m.label}</option>)}
                </select>
              </div>
              <p className="mt-1.5 truncate text-base font-bold">{pickedMethod?.label ?? '-'}</p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums">
                {pickedMethod ? `${fmt(pickedMethod.total)} · ${pickedMethod.count} iib` : '-'}
              </p>
            </Card>
          </div>
        );
      })()}

      {error && !data ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : view === 'products' ? (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Falanqaynta Badeecooyinka ({stats.allProducts.length})</h2>
              <p className="text-xs text-muted">
                Ugu badan: <b>{stats.topProducts[0]?.name ?? '-'}</b> ({fmt(stats.topProducts[0]?.total ?? 0)}) ·
                Ugu yar: <b>{stats.lowestProduct?.name ?? '-'}</b> ({fmt(stats.lowestProduct?.total ?? 0)})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input value={prodQ} onChange={(e) => setProdQ(e.target.value)} placeholder="Raadi badeeco..."
                  className="h-9 rounded-xl border border-line bg-card pl-9 pr-3 text-sm focus:border-primary focus:outline-none" />
              </div>
              <select value={prodSort} onChange={(e) => setProdSort(e.target.value as typeof prodSort)} aria-label="Kala horreynta"
                className="h-9 rounded-xl border border-line bg-card px-3 text-sm font-medium">
                <option value="rev_desc">Lacagta: Ugu badan → Ugu yar</option>
                <option value="rev_asc">Lacagta: Ugu yar → Ugu badan</option>
                <option value="qty_desc">Tirada: Ugu badan → Ugu yar</option>
                <option value="qty_asc">Tirada: Ugu yar → Ugu badan</option>
              </select>
            </div>
          </div>
          {stats.allProducts.length === 0 ? <p className="py-6 text-center text-sm text-muted">Xog ma jirto.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="pb-2">#</th>
                    <th className="pb-2">Badeeco</th>
                    <th className="pb-2 text-right">Tirada</th>
                    <th className="pb-2 text-right">Celcelis</th>
                    <th className="pb-2 text-right">Saamiga %</th>
                    <th className="pb-2 text-right">Wadarta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {stats.allProducts
                    .filter((p) => !prodQ.trim() || p.name.toLowerCase().includes(prodQ.trim().toLowerCase()))
                    .sort((a, b) => prodSort === 'rev_desc' ? b.total - a.total : prodSort === 'rev_asc' ? a.total - b.total : prodSort === 'qty_desc' ? b.qty - a.qty : a.qty - b.qty)
                    .map((p, idx) => (
                      <tr key={p.name} className="hover:bg-slate-50">
                        <td className="py-2.5 text-xs text-muted">{idx + 1}</td>
                        <td className="py-2.5 font-medium">{p.name}</td>
                        <td className="py-2.5 text-right tabular-nums">{p.qty}</td>
                        <td className="py-2.5 text-right tabular-nums text-muted">{fmt(p.qty ? Math.round(p.total / p.qty) : 0)}</td>
                        <td className="py-2.5 text-right tabular-nums text-muted">{stats.total ? ((p.total / stats.total) * 100).toFixed(1) : '0.0'}%</td>
                        <td className="py-2.5 text-right font-bold tabular-nums">{fmt(p.total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : view === 'summary' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><Filter className="h-4 w-4 text-primary" />Habka Lacag-bixinta</h2>
            {stats.methods.length === 0 ? <p className="text-sm text-muted">Xog ma jirto.</p> : (
              <ul className="divide-y divide-line">
                {stats.methods.map((m) => (
                  <li key={m.label} className="flex items-center justify-between py-2.5 text-sm">
                    <div><p className="font-semibold">{m.label}</p><p className="text-xs text-muted">{m.count} iib</p></div>
                    <span className="font-bold tabular-nums">{fmt(m.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold">Iibka Kaashiyeyaasha (Riix si aad u shaandhayso)</h2>
            {stats.cashiers.length === 0 ? <p className="text-sm text-muted">Xog ma jirto.</p> : (
              <ul className="divide-y divide-line">
                {stats.cashiers.map((c, idx) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setCashierId(cashierId === c.id ? '' : c.id)}
                      className={cn('flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left text-sm transition hover:bg-slate-50', cashierId === c.id && 'bg-primary-50')}>
                      <div>
                        <p className="font-semibold">{idx + 1}. {c.name}</p>
                        <p className="text-xs text-muted">{c.count} iib · {c.items} shay · Celcelis {fmt(c.count ? Math.round(c.total / c.count) : 0)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold tabular-nums">{fmt(c.total)}</p>
                        <p className="text-xs text-muted">{stats.total ? ((c.total / stats.total) * 100).toFixed(1) : '0.0'}%</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4 lg:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><Clock className="h-4 w-4 text-primary" />Saacadaha Ugu Mashquulka Badan (Peak Hours)</h2>
            {stats.hours.length === 0 ? <p className="text-sm text-muted">Xog ma jirto.</p> : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {stats.hours.slice(0, 12).map((h) => (
                  <div key={h.hour} className="rounded-xl border border-line p-3">
                    <p className="text-xs font-semibold text-muted">{String(h.hour).padStart(2, '0')}:00 - {String((h.hour + 1) % 24).padStart(2, '0')}:00</p>
                    <p className="mt-1 text-base font-bold tabular-nums">{fmt(h.total)}</p>
                    <p className="text-xs text-muted">{h.count} iib</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold">Badeecooyinka Lacagta Ugu Badan Soo Geliyay (Top 15)</h2>
            {stats.topProducts.length === 0 ? <p className="text-sm text-muted">Xog ma jirto.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="border-b border-line text-xs text-muted"><th className="pb-2">Badeeco</th><th className="pb-2 text-right">Tirada</th><th className="pb-2 text-right">Wadarta</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {stats.topProducts.map((p) => (
                      <tr key={p.name}><td className="py-2 font-medium">{p.name}</td><td className="py-2 text-right tabular-nums">{p.qty}</td><td className="py-2 text-right font-bold tabular-nums">{fmt(p.total)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold">Badeecooyinka Tirada Ugu Badan La Iibiyay (Top 15)</h2>
            {stats.topByQty.length === 0 ? <p className="text-sm text-muted">Xog ma jirto.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="border-b border-line text-xs text-muted"><th className="pb-2">Badeeco</th><th className="pb-2 text-right">Tirada</th><th className="pb-2 text-right">Wadarta</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {stats.topByQty.map((p) => (
                      <tr key={p.name}><td className="py-2 font-medium">{p.name}</td><td className="py-2 text-right font-bold tabular-nums">{p.qty}</td><td className="py-2 text-right tabular-nums">{fmt(p.total)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card>
          {rows.length === 0 ? <Empty icon={Receipt} title="Iib lama helin" text="Beddel shaandhada ama taariikhda si aad u aragto iibab kale." /> : (
            <ul className="divide-y divide-line">
              {rows.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setSel(s)} className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{s.receiptNo}</p>
                      <p className="text-xs text-muted">
                        {fmtDate(s.createdAt)} {fmtTime(s.createdAt)} · {s.cashierName} · {s.methodLabel}
                        {s.reference ? ` · ${s.reference}` : ''}{s.customerName ? ` · ${s.customerName}` : ''}
                      </p>
                    </div>
                    {s.needsReview && <Badge tone={s.reviewed ? 'slate' : 'amber'}>{s.reviewed ? 'La eegay' : 'Dib u eeg'}</Badge>}
                    <span className="font-bold tabular-nums">{fmt(s.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Dialog open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DialogContent title="Faahfaahinta iibka" description={sel?.receiptNo} size="sm" fullOnMobile>
          {sel && (<>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-100 p-4">
              {sel.needsReview && !!sel.reviewReasons?.length && (
                <div className={cn('rounded-xl border p-3 text-sm', sel.reviewed ? 'border-line bg-card text-muted' : 'border-amber-200 bg-amber-50 text-amber-800')}>
                  <p className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" />Sababaha dib-u-eegista</p>
                  <ul className="list-disc space-y-0.5 pl-5">{sel.reviewReasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
              )}
              <pre className="mx-auto w-fit max-w-full overflow-x-auto rounded-lg bg-[#ffffff] p-4 font-mono text-[11px] leading-snug text-[#0f172a] shadow-soft sm:text-xs">{receiptLines(sel, settings).join('\n')}</pre>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-line p-4">
              <Button variant="outline" onClick={() => void print(receiptLines(sel, settings, true), { ref: sel.receiptNo })}><Printer className="h-4 w-4" />Daabac</Button>
              <Button variant="outline" onClick={() => downloadPdf(receiptLines(sel, settings, true), `rasiid-${sel.receiptNo}.pdf`)}><Download className="h-4 w-4" />PDF</Button>
              {sel.needsReview && !sel.reviewed && <Button className="col-span-2" onClick={() => mark(sel)}>Calaamadee in la eegay</Button>}
            </div>
          </>)}
        </DialogContent>
      </Dialog>
    </div>
  );
}
