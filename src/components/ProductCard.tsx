import { useState } from 'react';
import { Check, PackageX, Plus } from 'lucide-react';
import type { Product } from '@/lib/types';
import { usePOS } from '@/state/pos';
import { SO } from '@/lib/so';
import { tintOf } from '@/lib/categories';
import { cn, fmt, fmtQty } from '@/lib/utils';

export function ProductCard({ p }: { p: Product }) {
  const { addToCart, flash, lines } = usePOS();
  const [unit, setUnit] = useState(p.units[0].name);
  const out = p.stock <= 0;
  const low = !out && p.stock <= p.lowStock;
  const flashing = flash?.productId === p.id;
  const inCart = lines.some((l) => l.product.id === p.id);
  const retail = p.units[0];
  const wholesale = p.units.length > 1 ? p.units.reduce((a, b) => (b.ratio > a.ratio ? b : a)) : null;
  const rows = p.units.filter((u) => u.name === retail.name || u.name === wholesale?.name || u.name === unit);
  const label = (u: { name: string }) => (u.name === retail.name ? 'Tafaariiq' : u.name === wholesale?.name ? 'Jumlo' : u.name);
  const add = () => { if (!out) addToCart(p, unit); };

  return (
    <div role="button" tabIndex={out ? -1 : 0} aria-disabled={out} aria-label={`Ku dar ${p.name}`} onClick={add}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); add(); } }}
      className={cn('group relative flex h-full select-none flex-col rounded-2xl border bg-card p-3 text-left shadow-soft transition',
        out ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md active:scale-[0.98]',
        inCart ? 'border-primary/60' : 'border-line', flashing && 'animate-pop ring-2 ring-primary')}>
      <div className={cn('relative mb-2.5 flex h-24 items-center justify-center rounded-xl text-5xl sm:h-28', tintOf(p.category))}>
        {p.image ? <img src={p.image} alt="" className="h-full w-full rounded-xl object-cover" /> : <span aria-hidden>{p.emoji}</span>}
        <span className={cn('absolute left-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
          out ? 'bg-red-100 text-danger' : low ? 'bg-amber-100 text-amber-700' : 'bg-card/90 text-primary-ink')}>
          <span className={cn('h-1.5 w-1.5 rounded-full', out ? 'bg-danger' : low ? 'bg-warning' : 'bg-success')} />
          {out ? SO.outOfStock : low ? SO.lowStock : SO.inStock}
        </span>
        {out && <PackageX className="absolute right-2 top-2 h-5 w-5 text-danger" />}
        {flashing && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white"><Check className="h-4 w-4" /></span>}
      </div>

      <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-tight">{p.name}</h3>
      <p className="mt-1 text-xs text-muted">Kayd: <span className="font-semibold text-ink">{fmtQty(p.stock)} {p.baseUnit}</span></p>

      <div className="mt-2 space-y-1">
        {rows.map((u) => (
          <div key={u.name} className={cn('flex items-baseline justify-between rounded-lg px-2 py-1 text-xs', u.name === unit ? 'bg-primary-50 text-primary-ink' : 'text-muted')}>
            <span>{label(u)}</span>
            <span className="text-sm font-bold tabular-nums">{fmt(u.price)}<span className="text-[11px] font-medium opacity-80"> / {u.name}</span></span>
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        {p.units.length > 1 ? (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Unugga iibka">
            {p.units.map((u) => (
              <button key={u.name} onClick={(e) => { e.stopPropagation(); setUnit(u.name); }} aria-pressed={u.name === unit} disabled={out}
                className={cn('h-8 rounded-lg border px-2 text-[11px] font-semibold transition', u.name === unit ? 'border-primary bg-primary text-white' : 'border-line bg-card text-muted hover:border-primary/50')}>
                {u.name}
              </button>
            ))}
          </div>
        ) : <span />}
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition', out ? 'bg-slate-100 text-slate-400' : 'bg-primary text-white group-hover:bg-primary-dark')}><Plus className="h-5 w-5" /></span>
      </div>
    </div>
  );
}
