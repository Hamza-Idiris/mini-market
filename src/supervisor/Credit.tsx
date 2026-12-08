import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, HandCoins, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import type { Product, Sale } from '@/lib/types';
import { ReceiptDialog, type Slip } from '@/components/ReceiptDialog';
import { paymentSlipLines, receiptLines } from '@/lib/receipt';
import { usePOS } from '@/state/pos';
import { cn, fmt, fmtDate, fmtQty, fmtTime, uid } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, inputCls, Label, MoneyField, Spinner, useLoad } from './common';

interface Customer { id: string; name: string; phone: string; creditLimit: number; balance: number; active: boolean }
interface Ledger { id: string; at: number; type: 'credit_sale' | 'payment'; amount: number; balanceAfter: number; note?: string; method?: string }

export function Credit({ onChanged }: { onChanged: () => void }) {
  const { data, error, loading, reload } = useLoad<Customer[]>('/customers');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const list = useMemo(() => (data ?? []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q)).sort((a, b) => b.balance - a.balance), [data, q]);
  const sel = data?.find((c) => c.id === selId) ?? null;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Amaahda</h1><p className="text-sm text-muted">Kaliya Supervisor-ku wuxuu diiwaangeliyaa amaahda iyo bixinta deynta.</p></div>
        <Button onClick={() => setNewOpen(true)}><UserPlus className="h-4 w-4" />Macmiil cusub</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={cn('space-y-3', sel && 'hidden lg:block')}>
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Raadi macmiil..." className={cn(inputCls, 'pl-9')} aria-label="Raadi macmiil" /></div>
          <Card>{list.length === 0 ? <Empty icon={HandCoins} title="Macmiil ma jiro" text="Ku dar macmiilka koowaad si aad amaah u diiwaangeliso." /> : (
            <ul className="divide-y divide-line">{list.map((c) => (
              <li key={c.id}><button onClick={() => setSelId(c.id)} className={cn('flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50', c.id === selId && 'bg-primary-50')}>
                <span className="min-w-0"><span className="block truncate font-semibold">{c.name}</span><span className="text-xs text-muted">{c.phone || 'Lambar ma jiro'}</span></span>
                <span className={cn('font-bold tabular-nums', c.balance > 0 && 'text-amber-600')}>{fmt(c.balance)}</span></button></li>
            ))}</ul>)}</Card>
        </div>
        <div className={cn(!sel && 'hidden lg:block')}>
          {sel ? <Detail key={sel.id} c={sel} onBack={() => setSelId(null)} onChanged={() => { void reload(); onChanged(); }} />
            : <Card><Empty icon={HandCoins} title="Dooro macmiil" text="Dooro macmiil si aad u aragto deynta iyo taariikhda." /></Card>}
        </div>
      </div>
      <NewCustomer open={newOpen} onClose={() => setNewOpen(false)} onDone={(id) => { setNewOpen(false); setSelId(id); void reload(); }} />
    </div>
  );
}

function Detail({ c, onBack, onChanged }: { c: Customer; onBack: () => void; onChanged: () => void }) {
  const led = useLoad<(Ledger & { sale?: Sale })[]>(`/customers/${c.id}/ledger`);
  const { settings, auth } = usePOS();
  const [slip, setSlip] = useState<Slip | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const refresh = () => { void led.reload(); onChanged(); };
  return (
    <Card className="p-4">
      <button onClick={onBack} className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-muted lg:hidden"><ArrowLeft className="h-4 w-4" />Dib u noqo</button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">{c.name}</h2><p className="text-sm text-muted">{c.phone || 'Lambar ma jiro'}</p></div>
        <div className="text-right"><p className="text-xs text-muted">Deyn hadda</p><p className={cn('text-2xl font-extrabold tabular-nums', c.balance > 0 && 'text-amber-600')}>{fmt(c.balance)}</p>
          <p className="text-xs text-muted">Xad: {fmt(c.creditLimit)} - Hadhay: {fmt(Math.max(0, c.creditLimit - c.balance))}</p></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button onClick={() => setSaleOpen(true)}><Plus className="h-4 w-4" />Amaah cusub</Button>
        <Button variant="outline" onClick={() => setPayOpen(true)} disabled={c.balance <= 0}>Bixin deyn</Button>
      </div>
      <h3 className="mb-1 mt-5 text-sm font-bold">Taariikhda</h3>
      {led.loading ? <Spinner /> : led.error ? <ErrorBox message={led.error} onRetry={led.reload} /> : !led.data?.length ? <p className="py-8 text-center text-sm text-muted">Wax dhaqdhaqaaq ah ma jiro.</p> : (
        <ul className="divide-y divide-line">{led.data.map((l) => {
          const itemsPreview = l.sale?.items?.length
            ? l.sale.items.map((it) => `${it.name} ×${it.qty}`).join(', ')
            : '';
          const openSale = () => {
            if (!l.sale) return;
            setSlip({ lines: receiptLines(l.sale, settings), title: 'Faahfaahinta amaahda', subtitle: `Rasiid ${l.sale.receiptNo}`, pdfName: `amaah-${l.sale.receiptNo}.pdf`, ref: l.sale.receiptNo });
          };
          return (
            <li key={l.id}>
              {l.sale ? (
                <button type="button" onClick={openSale} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{l.type === 'payment' ? 'Bixin deyn' : 'Amaah'} {l.note && <span className="font-normal text-muted">- {l.note}</span>}</p>
                    {itemsPreview && <p className="truncate text-xs font-medium text-primary-ink">{itemsPreview}</p>}
                    <p className="text-xs text-muted">{fmtDate(l.at)} {fmtTime(l.at)} - Haraaga {fmt(l.balanceAfter)}</p>
                  </div>
                  <Badge tone={l.amount < 0 ? 'green' : 'amber'}>{l.amount < 0 ? '-' : '+'}{fmt(Math.abs(l.amount))}</Badge>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 px-2 py-3">
                  <div className="min-w-0"><p className="text-sm font-semibold">{l.type === 'payment' ? 'Bixin deyn' : 'Amaah'} {l.note && <span className="font-normal text-muted">- {l.note}</span>}</p><p className="text-xs text-muted">{fmtDate(l.at)} {fmtTime(l.at)} - Haraaga {fmt(l.balanceAfter)}</p></div>
                  <Badge tone={l.amount < 0 ? 'green' : 'amber'}>{l.amount < 0 ? '-' : '+'}{fmt(Math.abs(l.amount))}</Badge>
                </div>
              )}
            </li>
          );
        })}</ul>)}
      <CreditSale open={saleOpen} c={c} onClose={() => setSaleOpen(false)} onDone={(sale) => {
        setSaleOpen(false); refresh();
        setSlip({ lines: receiptLines(sale, settings), title: 'Rasiidka amaahda', subtitle: `Rasiid ${sale.receiptNo}`, pdfName: `amaah-${sale.receiptNo}.pdf`, ref: sale.receiptNo });
      }} />
      <Payment open={payOpen} c={c} onClose={() => setPayOpen(false)} onDone={(amount, method) => {
        setPayOpen(false); refresh();
        const at = Date.now();
        setSlip({ lines: paymentSlipLines({ customerName: c.name, amount, method, balanceAfter: c.balance - amount, at, by: auth?.user.name ?? '' }, settings),
          title: 'Rasiidka bixinta deynta', subtitle: c.name, pdfName: `bixin-${at}.pdf` });
      }} />
      <ReceiptDialog slip={slip} onClose={() => setSlip(null)} />
    </Card>
  );
}

function NewCustomer({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [limit, setLimit] = useState(0); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setName(''); setPhone(''); setLimit(0); } }, [open]);
  const save = async () => {
    setBusy(true);
    try { const c = await call<Customer>('/customers', 'POST', { name, phone, creditLimit: limit }); toast('Macmiilka waa la daray.', 'success'); onDone(c.id); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Macmiil cusub" size="sm">
        <div className="space-y-4 p-5">
          <div><Label htmlFor="cn">Magaca</Label><input id="cn" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoFocus /></div>
          <div><Label htmlFor="cp">Taleefan</Label><input id="cp" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={inputCls} /></div>
          <div><Label htmlFor="cl">Xadka amaahda</Label><MoneyField id="cl" value={limit} onChange={setLimit} /></div>
          <Button className="w-full" disabled={busy || !name.trim() || limit <= 0} onClick={save}>Kaydi macmiilka</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Payment({ open, c, onClose, onDone }: { open: boolean; c: Customer; onClose: () => void; onDone: (amount: number, method: string) => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(0); const [method, setMethod] = useState('cash'); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setAmount(0); setMethod('cash'); } }, [open]);
  const save = async () => {
    setBusy(true);
    try { await call('/credit-payments', 'POST', { customerId: c.id, amount, method }); toast('Bixinta waa la diiwaangeliyay.', 'success'); onDone(amount, METHODS[method] ?? method); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Bixin deyn" description={`${c.name} - deyn ${fmt(c.balance)}`} size="sm">
        <div className="space-y-4 p-5">
          <div><Label htmlFor="pa">Lacagta la bixiyay</Label><MoneyField id="pa" value={amount} onChange={setAmount} />
            <Button variant="soft" size="sm" className="mt-2" onClick={() => setAmount(c.balance)}>Dhammaan ({fmt(c.balance)})</Button></div>
          <div><Label htmlFor="pm">Habka</Label>
            <select id="pm" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>{Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          {amount > c.balance && <p className="text-sm font-medium text-danger">Lacagta way ka badan tahay deynta.</p>}
          <Button className="w-full" disabled={busy || amount <= 0 || amount > c.balance} onClick={save}>Xaqiiji bixinta</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const METHODS: Record<string, string> = { cash: 'Kaash', evc: 'EVC Plus', zaad: 'ZAAD', sahal: 'Sahal', other: 'Kale' };

interface L { productId: string; unit: string; qty: number }
function CreditSale({ open, c, onClose, onDone }: { open: boolean; c: Customer; onClose: () => void; onDone: (sale: Sale) => void }) {
  const toast = useToast();
  const cat = useLoad<{ products: Product[] }>(open ? '/catalog' : null);
  const [q, setQ] = useState(''); const [lines, setLines] = useState<L[]>([]); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const [txId, setTxId] = useState(uid());
  useEffect(() => { if (open) { setQ(''); setLines([]); setNote(''); setTxId(uid()); } }, [open]);
  const prods = cat.data?.products ?? [];
  const by = (id: string) => prods.find((p) => p.id === id);
  const hits = q.trim() ? prods.filter((p) => p.stock > 0 && (p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase()) || p.barcode.includes(q))).slice(0, 5) : [];
  const total = lines.reduce((s, l) => { const p = by(l.productId); const u = p?.units.find((x) => x.name === l.unit); return s + (u ? Math.round(u.price * l.qty) : 0); }, 0);
  const over = c.balance + total > c.creditLimit;
  const add = (p: Product) => { setLines((ls) => ls.some((l) => l.productId === p.id && l.unit === p.units[0].name) ? ls : [...ls, { productId: p.id, unit: p.units[0].name, qty: 1 }]); setQ(''); };
  const upd = (i: number, patch: Partial<L>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const save = async () => {
    setBusy(true);
    try { const r = await call<{ sale: Sale }>('/credit-sales', 'POST', { id: txId, customerId: c.id, items: lines, note: note.trim() || undefined }); toast('Amaahda waa la diiwaangeliyay.', 'success'); onDone(r.sale); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent title="Amaah cusub" description={`${c.name} - hadhay ${fmt(Math.max(0, c.creditLimit - c.balance))}`} size="lg" fullOnMobile>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {cat.loading ? <Spinner /> : cat.error ? <ErrorBox message={cat.error} onRetry={cat.reload} /> : (
            <>
              <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Raadi badeeco si aad ugu darto..." className={cn(inputCls, 'pl-9')} aria-label="Raadi badeeco" />
                {hits.length > 0 && <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-line bg-card shadow-pop">{hits.map((p) => (
                  <li key={p.id}><button onClick={() => add(p)} className="flex min-h-[48px] w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-primary-50"><span className="text-xl">{p.emoji}</span><span className="flex-1 font-semibold">{p.name}</span><span className="text-muted">{fmt(p.units[0].price)}</span></button></li>))}</ul>}
              </div>
              {lines.length === 0 ? <p className="py-8 text-center text-sm text-muted">Ku dar badeecooyinka amaahda.</p> : (
                <ul className="space-y-2">{lines.map((l, i) => { const p = by(l.productId); const u = p?.units.find((x) => x.name === l.unit); if (!p || !u) return null;
                  return (
                    <li key={`${l.productId}${l.unit}${i}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
                      <span className="min-w-[8rem] flex-1 text-sm font-semibold">{p.emoji} {p.name}</span>
                      <select value={l.unit} onChange={(e) => upd(i, { unit: e.target.value })} aria-label="Unugga" className="h-10 rounded-lg border border-line px-2 text-sm">{p.units.map((x) => <option key={x.name}>{x.name}</option>)}</select>
                      <input value={fmtQty(l.qty)} inputMode="decimal" aria-label="Tirada" onChange={(e) => { const n = parseFloat(e.target.value.replace(',', '.')); upd(i, { qty: isNaN(n) || n <= 0 ? 1 : u.decimal ? n : Math.floor(n) || 1 }); }} className="h-10 w-16 rounded-lg border border-line text-center text-sm font-bold" />
                      <span className="w-20 text-right text-sm font-bold tabular-nums">{fmt(Math.round(u.price * l.qty))}</span>
                      <button onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Ka saar" className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                    </li>); })}</ul>)}
              <div><Label htmlFor="nn">Fiiro gaar ah (ikhtiyaar)</Label><input id="nn" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={inputCls} /></div>
            </>)}
        </div>
        <div className="shrink-0 space-y-2 border-t border-line p-4">
          <div className="flex items-center justify-between"><span className="text-sm font-semibold">Wadarta amaahda</span><span className="text-2xl font-extrabold tabular-nums text-primary-ink">{fmt(total)}</span></div>
          {over && <p className="text-sm font-medium text-danger">Xadka amaahda macmiilkan ayaa la dhaafayaa.</p>}
          <Button size="lg" className="w-full" disabled={busy || lines.length === 0 || over} onClick={save}>Diiwaangeli amaahda</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
