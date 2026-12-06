import { useEffect, useMemo, useState } from 'react';
import { Package, Plus, Search, Trash2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import type { Product, Unit } from '@/lib/types';
import { cn, fmt, fmtQty, uid } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, inputCls, Label, MoneyField, Spinner, useLoad } from './common';

type AP = Product & { costPrice: number; active?: boolean };

export function ProductsAdmin() {
  const { data, error, loading, reload } = useLoad<AP[]>('/admin/products');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<AP | 'new' | null>(null);
  const [stock, setStock] = useState<AP | null>(null);
  const list = useMemo(() => (data ?? []).filter((p) => !q.trim() || p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase()) || p.barcode.includes(q)), [data, q]);
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Badeecooyin iyo Kayd</h1><p className="text-sm text-muted">Kaliya Supervisor-ku wuu beddeli karaa qiimaha, kaydka iyo unugyada.</p></div>
        <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4" />Badeeco cusub</Button>
      </div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Raadi magac, SKU ama barcode..." className={cn(inputCls, 'pl-9')} aria-label="Raadi badeeco" /></div>
      <Card>{list.length === 0 ? <Empty icon={Package} title="Badeeco lama helin" /> : (
        <ul className="divide-y divide-line">{list.map((p) => {
          const out = p.stock <= 0; const low = !out && p.stock <= p.lowStock;
          return (
            <li key={p.id} className={cn('flex flex-wrap items-center gap-3 p-3 sm:p-4', p.active === false && 'opacity-50')}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-2xl">{p.emoji}</span>
              <div className="min-w-0 flex-1 basis-40"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-muted">{p.sku} - {p.units.map((u) => `${u.name} ${fmt(u.price)}`).join(' / ')}</p></div>
              <div className="text-right"><p className={cn('font-bold tabular-nums', out ? 'text-danger' : low ? 'text-amber-600' : '')}>{fmtQty(p.stock)} {p.baseUnit}</p>
                <div className="mt-0.5 flex justify-end gap-1">{p.active === false ? <Badge>La hakiyay</Badge> : out ? <Badge tone="red">Dhamaaday</Badge> : low ? <Badge tone="amber">Yar</Badge> : <Badge tone="green">Diyaar</Badge>}</div></div>
              <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setStock(p)}>Kayd</Button><Button variant="outline" size="sm" onClick={() => setEdit(p)}>Beddel</Button></div>
            </li>);
        })}</ul>)}</Card>
      <ProductForm target={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); void reload(); }} />
      <StockDialog p={stock} onClose={() => setStock(null)} onDone={() => { setStock(null); void reload(); }} />
    </div>
  );
}

interface UnitRow extends Unit { k: string }
function ProductForm({ target, onClose, onDone }: { target: AP | 'new' | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const isNew = target === 'new';
  const [f, setF] = useState({ name: '', emoji: '📦', category: 'kale', sku: '', barcode: '', lowStock: 0, costPrice: 0, stock: 0, quick: false, active: true });
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!target) return;
    if (target === 'new') { setF({ name: '', emoji: '📦', category: 'kale', sku: '', barcode: '', lowStock: 0, costPrice: 0, stock: 0, quick: false, active: true }); setUnits([{ k: uid(), name: 'Xabbo', ratio: 1, price: 0 }]); }
    else { setF({ name: target.name, emoji: target.emoji, category: target.category, sku: target.sku, barcode: target.barcode, lowStock: target.lowStock, costPrice: target.costPrice, stock: 0, quick: !!target.quick, active: target.active !== false }); setUnits(target.units.map((u) => ({ ...u, k: uid() }))); }
  }, [target]);
  const setU = (i: number, p: Partial<UnitRow>) => setUnits((us) => us.map((u, j) => (j === i ? { ...u, ...p } : u)));
  const valid = f.name.trim() && f.sku.trim() && f.barcode.trim() && units.length > 0 && units.every((u) => u.name.trim() && u.ratio > 0 && u.price > 0) && units[0]?.ratio === 1;
  const save = async () => {
    setBusy(true);
    const body = { name: f.name, emoji: f.emoji, category: f.category, sku: f.sku, barcode: f.barcode, lowStock: f.lowStock, costPrice: f.costPrice, quick: f.quick,
      units: units.map(({ k, ...u }) => { void k; return u; }), ...(isNew ? { stock: f.stock } : { active: f.active }) };
    try {
      if (isNew) await call('/admin/products', 'POST', body); else await call(`/products/${(target as AP).id}`, 'PUT', body);
      toast('Badeecada waa la kaydiyay.', 'success'); onDone();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent title={isNew ? 'Badeeco cusub' : 'Beddel badeecada'} size="lg" fullOnMobile>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-[4.5rem_1fr] gap-3"><div><Label htmlFor="pe">Sawir</Label><input id="pe" value={f.emoji} onChange={(e) => setF({ ...f, emoji: e.target.value })} className={cn(inputCls, 'text-center text-xl')} maxLength={4} /></div>
            <div><Label htmlFor="pn">Magaca</Label><input id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></div></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label htmlFor="pc">Qaybta</Label><select id="pc" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={inputCls}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
            <div><Label htmlFor="ps">SKU</Label><input id="ps" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} className={inputCls} /></div>
            <div><Label htmlFor="pb">Barcode</Label><input id="pb" value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} inputMode="numeric" className={inputCls} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label htmlFor="pk">Qiimaha iibsashada (unugga koowaad)</Label><MoneyField id="pk" value={f.costPrice} onChange={(v) => setF({ ...f, costPrice: v })} /></div>
            <div><Label htmlFor="pl">Xadka kayd-yar</Label><input id="pl" value={f.lowStock || ''} onChange={(e) => setF({ ...f, lowStock: Number(e.target.value.replace(/[^0-9.]/g, '')) || 0 })} inputMode="decimal" className={inputCls} /></div>
            {isNew && <div><Label htmlFor="pi">Kayd bilow</Label><input id="pi" value={f.stock || ''} onChange={(e) => setF({ ...f, stock: Number(e.target.value.replace(/[^0-9.]/g, '')) || 0 })} inputMode="decimal" className={inputCls} /></div>}
          </div>

          <div>
            <p className="mb-1 text-sm font-semibold">Unugyada iyo qiimaha</p>
            <p className="mb-2 text-xs text-muted">Unugga koowaad waa unugga aasaasiga ah (ratio = 1). Ratio: immisa unug aasaasi ah ayuu ka kooban yahay (tusaale 1 Kartoon = 24 Dhalo).</p>
            <ul className="space-y-2">{units.map((u, i) => (
              <li key={u.k} className="grid grid-cols-[1fr_5rem_6.5rem_auto] items-end gap-2">
                <div><span className="mb-1 block text-xs text-muted">Unug</span><input value={u.name} onChange={(e) => setU(i, { name: e.target.value })} aria-label="Magaca unugga" className={inputCls} /></div>
                <div><span className="mb-1 block text-xs text-muted">Ratio</span><input value={u.ratio || ''} disabled={i === 0} onChange={(e) => setU(i, { ratio: Number(e.target.value.replace(/[^0-9.]/g, '')) || 0 })} inputMode="decimal" aria-label="Ratio" className={inputCls} /></div>
                <div><span className="mb-1 block text-xs text-muted">Qiimo</span><MoneyField value={u.price} onChange={(v) => setU(i, { price: v })} /></div>
                <button onClick={() => setUnits((us) => us.filter((_, j) => j !== i))} disabled={i === 0} aria-label="Ka saar unugga" className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-red-50 hover:text-danger disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
              </li>))}</ul>
            {units.length < 6 && <Button variant="soft" size="sm" className="mt-2" onClick={() => setUnits((us) => [...us, { k: uid(), name: '', ratio: 0, price: 0 }])}><Plus className="h-4 w-4" />Ku dar unug</Button>}
          </div>

          <div className="flex flex-wrap gap-5 text-sm font-medium">
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={f.quick} onChange={(e) => setF({ ...f, quick: e.target.checked })} className="h-5 w-5 accent-primary" />Ku dar "Degdeg ah"</label>
            {!isNew && <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="h-5 w-5 accent-primary" />Firfircoon (kaashiyuhu wuu arkaa)</label>}
          </div>
        </div>
        <div className="flex shrink-0 gap-3 border-t border-line p-4"><Button variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Jooji</Button><Button className="flex-[2]" onClick={save} disabled={busy || !valid}>Kaydi</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function StockDialog({ p, onClose, onDone }: { p: AP | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [sign, setSign] = useState<1 | -1>(1); const [qty, setQty] = useState(''); const [reason, setReason] = useState('Bakhaar cusub'); const [busy, setBusy] = useState(false);
  useEffect(() => { setSign(1); setQty(''); setReason('Bakhaar cusub'); }, [p]);
  const n = Number(qty.replace(',', '.')) || 0;
  const next = p ? Math.round((p.stock + sign * n) * 1000) / 1000 : 0;
  const save = async () => {
    if (!p) return; setBusy(true);
    try { await call('/stock-adjustments', 'POST', { productId: p.id, delta: sign * n, reason }); toast('Kaydka waa la cusboonaysiiyay.', 'success'); onDone(); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!p} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Hagaaji kaydka" description={p ? `${p.name} - hadda ${fmtQty(p.stock)} ${p.baseUnit}` : undefined} size="sm">
        {p && (
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-2"><Button variant={sign === 1 ? 'default' : 'outline'} onClick={() => setSign(1)}>Kordhi</Button><Button variant={sign === -1 ? 'danger' : 'outline'} onClick={() => setSign(-1)}>Dhimis</Button></div>
            <div><Label htmlFor="sq">Tirada ({p.baseUnit})</Label><input id="sq" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9.,]/g, ''))} inputMode="decimal" className={inputCls} autoFocus /></div>
            <div><Label htmlFor="sr">Sababta</Label><select id="sr" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>{['Bakhaar cusub', 'Waa jabay / waa dhacay', 'Sax tiris', 'Kale'].map((r) => <option key={r}>{r}</option>)}</select></div>
            {n > 0 && <p className={cn('rounded-xl p-3 text-sm font-semibold', next < 0 ? 'bg-red-50 text-danger' : 'bg-primary-50 text-primary-ink')}>{next < 0 ? 'Kaydku ma noqon karo wax ka yar eber.' : `Kayd cusub: ${fmtQty(next)} ${p.baseUnit}`}</p>}
            <Button className="w-full" disabled={busy || n <= 0 || next < 0} onClick={save}>Kaydi</Button>
          </div>)}
      </DialogContent>
    </Dialog>
  );
}
