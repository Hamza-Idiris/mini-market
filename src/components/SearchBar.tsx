import { useMemo, useState } from 'react';
import { ScanBarcode, Search, X } from 'lucide-react';
import { usePOS } from '@/state/pos';
import { fmt } from '@/lib/utils';

export const matches = (q: string, p: { name: string; sku: string; barcode: string }) => {
  const s = q.trim().toLowerCase();
  return !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.barcode.includes(s);
};

export function SearchBar({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  const { products, addToCart, searchRef } = usePOS();
  const [focus, setFocus] = useState(false);
  const sugg = useMemo(() => (query.trim() ? products.filter((p) => matches(query, p)).slice(0, 6) : []), [query, products]);

  const onEnter = () => {
    const s = query.trim().toLowerCase();
    if (!s) return;
    const exact = products.find((p) => p.barcode === s || p.sku.toLowerCase() === s);
    const hit = exact ?? (sugg.length === 1 ? sugg[0] : undefined);
    if (hit) { addToCart(hit); setQuery(''); } // scanner-ka: barcode + Enter
  };

  return (
    <div className="relative rounded-2xl border border-line bg-card p-2 shadow-soft">
      <div className="flex items-center gap-2">
        <Search className="ml-2 h-5 w-5 shrink-0 text-muted" />
        <input
          ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 120)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } if (e.key === 'Escape') setQuery(''); }}
          placeholder="Raadi magac, barcode ama SKU... (F2)" autoComplete="off" inputMode="search" aria-label="Raadi badeeco"
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400"
        />
        {query ? (
          <button onClick={() => { setQuery(''); searchRef.current?.focus(); }} aria-label="Nadiifi raadinta" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-slate-100"><X className="h-5 w-5" /></button>
        ) : (
          <span className="mr-1 hidden h-10 items-center gap-1.5 rounded-xl bg-slate-50 px-3 text-xs font-medium text-muted sm:flex"><ScanBarcode className="h-4 w-4" />Scanner diyaar</span>
        )}
      </div>
      {focus && sugg.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl border border-line bg-card shadow-pop" role="listbox">
          {sugg.map((p) => (
            <li key={p.id}>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => { addToCart(p); setQuery(''); }} disabled={p.stock <= 0}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-primary-50 disabled:opacity-50">
                <span className="text-2xl">{p.emoji}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name}</span><span className="text-xs text-muted">{p.sku} - {p.barcode}</span></span>
                <span className="text-sm font-bold text-primary-ink">{p.stock <= 0 ? 'Dhamaaday' : fmt(p.units[0].price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
