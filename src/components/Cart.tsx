import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { usePOS, type ResolvedLine } from '@/state/pos';
import { tintOf } from '@/lib/categories';
import { cn, fmt, fmtQty, parseMoney } from '@/lib/utils';
import { Button } from '@/components/ui/button';

function QtyInput({ value, decimal, onCommit }: { value: number; decimal?: boolean; onCommit: (n: number) => number }) {
  const [t, setT] = useState(fmtQty(value));
  useEffect(() => setT(fmtQty(value)), [value]);
  const commit = () => {
    const n = parseFloat(t.replace(',', '.'));
    setT(fmtQty(isNaN(n) ? value : onCommit(n)));
  };
  return (
    <input value={t} inputMode={decimal ? 'decimal' : 'numeric'} aria-label="Tirada"
      onChange={(e) => setT(e.target.value.replace(/[^0-9.,]/g, ''))} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className="h-10 w-14 rounded-lg border border-line bg-card text-center text-sm font-bold tabular-nums focus:border-primary focus:outline-none" />
  );
}

function Line({ r }: { r: ResolvedLine }) {
  const { setQty, changeUnit, removeLine } = usePOS();
  const { line, product, unit } = r;
  const step = (d: number) => setQty(line.key, line.qty + d);
  return (
    <li className="rounded-2xl border border-line bg-card p-3">
      <div className="flex items-start gap-3">
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl', tintOf(product.category))}>{product.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{product.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {product.units.length > 1 ? (
              <select value={line.unit} onChange={(e) => changeUnit(line.key, e.target.value)} aria-label="Unugga"
                className="h-8 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-ink focus:border-primary focus:outline-none">
                {product.units.map((u) => <option key={u.name} value={u.name}>{u.name}</option>)}
              </select>
            ) : <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold text-ink">{unit.name}</span>}
            <span>{fmt(unit.price)} / {unit.name}</span>
          </div>
        </div>
        <button onClick={() => removeLine(line.key)} aria-label={`Ka saar ${product.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-red-50 hover:text-danger"><Trash2 className="h-5 w-5" /></button>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Dhimis" onClick={() => step(-1)} disabled={line.qty <= (unit.decimal ? 0.001 : 1)}><Minus className="h-4 w-4" /></Button>
          <QtyInput value={line.qty} decimal={unit.decimal} onCommit={(n) => setQty(line.key, n)} />
          <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Kordhi" onClick={() => step(1)} disabled={line.qty >= r.maxQty}><Plus className="h-4 w-4" /></Button>
        </div>
        <p className="text-base font-extrabold tabular-nums">{fmt(r.subtotal)}</p>
      </div>
    </li>
  );
}

function DiscountInput() {
  const { discount, discountCap, setDiscount, settings } = usePOS();
  const [t, setT] = useState(discount ? (discount / 100).toFixed(2) : '');
  useEffect(() => setT(discount ? (discount / 100).toFixed(2) : ''), [discount]);
  const commit = () => { const c = parseMoney(t); setDiscount(Math.min(c, discountCap)); setT(Math.min(c, discountCap) ? (Math.min(c, discountCap) / 100).toFixed(2) : ''); };
  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-[11px] text-muted sm:inline">ugu badnaan {settings.maxDiscountPct}% ({fmt(discountCap)})</span>
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
        <input value={t} onChange={(e) => setT(e.target.value.replace(/[^0-9.,]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          inputMode="decimal" placeholder="0.00" aria-label="Qiimo-dhimis" disabled={discountCap === 0}
          className="h-9 w-24 rounded-lg border border-line bg-card pl-6 pr-2 text-right text-sm font-semibold tabular-nums focus:border-primary focus:outline-none disabled:bg-slate-50" />
      </div>
    </div>
  );
}

export function OrderSummary() {
  const { totals, tendered, lines } = usePOS();
  const qty = lines.length;
  return (
    <section aria-label="Soo koobid" className="space-y-2 rounded-2xl bg-slate-50 p-4">
      <Row label="Wadarta badeecooyinka" value={`${qty}`} />
      <Row label="Wadarta hoose" value={fmt(totals.subtotal)} />
      <div className="flex items-center justify-between text-sm"><span className="text-muted">Qiimo-dhimis</span>{lines.length > 0 ? <DiscountInput /> : <span className="font-semibold tabular-nums">{fmt(0)}</span>}</div>
      <div className="flex items-end justify-between border-t border-line pt-3">
        <span className="text-sm font-semibold">Wadarta guud</span>
        <span className="text-3xl font-extrabold leading-none tracking-tight text-primary-ink tabular-nums">{fmt(totals.total)}</span>
      </div>
      <Row label="Lacagta la bixiyay" value={fmt(tendered)} muted />
      <Row label="Haraaga macmiilka" value={fmt(totals.change)} muted />
    </section>
  );
}
const Row = ({ label, value, muted }: { label: string; value: string; muted?: boolean }) => (
  <div className={cn('flex items-center justify-between text-sm', muted && 'text-xs')}><span className="text-muted">{label}</span><span className="font-semibold tabular-nums">{value}</span></div>
);

export function Cart({ embedded, onPay, onClear }: { embedded?: boolean; onPay: () => void; onClear: () => void }) {
  const { lines, totals, canSell } = usePOS();
  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-card', !embedded && 'rounded-2xl border border-line shadow-soft')}>
      {!embedded && (
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2.5"><ShoppingCart className="h-5 w-5 text-primary" /><h2 className="font-bold">Gaariga Iibka</h2>
            <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-bold text-primary-ink">{lines.length} badeeco</span></div>
          <Button variant="ghost" size="sm" onClick={onClear} disabled={lines.length === 0} className="hover:text-danger">Nadiifi (F8)</Button>
        </div>
      )}
      {embedded && lines.length > 0 && <div className="flex justify-end border-b border-line px-3 py-2"><Button variant="ghost" size="sm" onClick={onClear} className="hover:text-danger">Nadiifi gaariga</Button></div>}

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface/60 p-3">
        {lines.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
            <span className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-primary-50 text-primary"><ShoppingCart className="h-9 w-9" /></span>
            <p className="font-bold">Gaarigu waa madhan yahay</p>
            <p className="mt-1 max-w-[16rem] text-sm text-muted">Dooro badeeco ama scan garee barcode si iibka aad u bilowdo.</p>
          </div>
        ) : <ul className="space-y-2">{lines.map((r) => <Line key={r.line.key} r={r} />)}</ul>}
      </div>

      <div className="shrink-0 space-y-3 border-t border-line p-3">
        <OrderSummary />
        <Button size="lg" className="h-14 w-full text-base" disabled={lines.length === 0 || totals.total <= 0 || !canSell} onClick={onPay}>Lacag Bixi (F4)</Button>
        {!canSell && <p className="text-center text-xs text-warning">Sanduuqa ma furna ama xidhid ayaa la codsaday.</p>}
      </div>
    </div>
  );
}
