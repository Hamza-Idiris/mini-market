import { useEffect, useState } from 'react';
import { Banknote, Loader2, Smartphone, Wallet, Info } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { usePOS } from '@/state/pos';
import { useToast } from '@/components/ui/toast';
import { SO } from '@/lib/so';
import type { Sale } from '@/lib/types';
import { cn, fmt, parseMoney } from '@/lib/utils';

const ICON = { cash: Banknote, mobile: Smartphone, other: Wallet };

export function PaymentDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (s: Sale) => void }) {
  const { settings, totals, setTendered, completeSale, online } = usePOS();
  const toast = useToast();
  const [methodId, setMethodId] = useState('cash');
  const [recv, setRecv] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [credit, setCredit] = useState(false);

  const method = settings.paymentMethods.find((m) => m.id === methodId) ?? settings.paymentMethods[0];
  const total = totals.total;
  const received = method.kind === 'cash' ? parseMoney(recv) : total;
  const diff = received - total;
  const change = method.kind === 'cash' ? Math.max(0, diff) : 0;
  const remaining = Math.max(0, -diff);
  const can = total > 0 && received >= total && !busy;

  useEffect(() => { if (open) { setMethodId('cash'); setRecv(''); setRef(''); setBusy(false); setCredit(false); } else setTendered(0); }, [open, setTendered]);
  useEffect(() => { if (open) setTendered(received); }, [open, received, setTendered]);

  const confirm = async () => {
    if (!can) return;
    setBusy(true);
    try {
      const sale = await completeSale({ method, received, reference: ref.trim() || undefined });
      toast(online ? 'Iibka waa la dhammeeyay.' : SO.saved, 'success');
      onDone(sale);
    } catch (e) {
      toast(e instanceof Error && e.message !== 'busy' ? e.message : 'Iibka lama dhammayn karin.', 'error');
      setBusy(false);
    }
  };
  const quick = [5, 10, 20, 50, 100];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent title="Lacag Bixi" fullOnMobile>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <div className="rounded-2xl bg-primary-50 p-4 text-center">
            <p className="text-sm font-medium text-primary-ink">Wadarta la bixinayo</p>
            <p className="text-4xl font-extrabold tracking-tight text-primary-ink tabular-nums">{fmt(total)}</p>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Habka lacag-bixinta</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {settings.paymentMethods.map((m) => {
                const I = ICON[m.kind]; const on = m.id === methodId;
                return (
                  <button key={m.id} onClick={() => setMethodId(m.id)} aria-pressed={on}
                    className={cn('flex h-14 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition', on ? 'border-primary bg-primary-50 text-primary-ink ring-2 ring-primary/30' : 'border-line hover:border-primary/50')}>
                    <I className="h-5 w-5" />{m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {method.kind === 'cash' ? (
            <div>
              <label htmlFor="recv" className="mb-2 block text-sm font-semibold">Lacagta la helay</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-muted">$</span>
                <input id="recv" value={recv} onChange={(e) => setRecv(e.target.value.replace(/[^0-9.,]/g, ''))} inputMode="decimal" placeholder="0.00" autoFocus
                  className="h-16 w-full rounded-2xl border border-line pl-10 pr-4 text-3xl font-bold tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="soft" size="sm" onClick={() => setRecv((total / 100).toFixed(2))}>Sax</Button>
                {quick.map((q) => <Button key={q} variant="outline" size="sm" onClick={() => setRecv(String(q))}>${q}</Button>)}
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="ref" className="mb-2 block text-sm font-semibold">Tixraaca macaamilka (ikhtiyaar)</label>
              <input id="ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Tusaale: TX123456789" autoComplete="off"
                className="h-14 w-full rounded-2xl border border-line px-4 text-lg font-semibold focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className={cn('rounded-2xl p-3', remaining > 0 ? 'bg-red-50' : 'bg-slate-50')}>
              <p className="text-xs text-muted">Haraaga la bixinayo</p><p className={cn('text-xl font-bold tabular-nums', remaining > 0 && 'text-danger')}>{fmt(remaining)}</p>
            </div>
            <div className={cn('rounded-2xl p-3', change > 0 ? 'bg-primary-50' : 'bg-slate-50')}>
              <p className="text-xs text-muted">Haraaga macmiilka (lacag celin)</p><p className={cn('text-xl font-bold tabular-nums', change > 0 && 'text-primary-ink')}>{fmt(change)}</p>
            </div>
          </div>

          <div>
            <button onClick={() => setCredit((c) => !c)} className="flex items-center gap-1.5 text-sm font-medium text-muted underline-offset-2 hover:text-ink hover:underline"><Info className="h-4 w-4" />Macmiilku amaah ma codsanayaa?</button>
            {credit && <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800" role="status">{SO.creditNeedsSupervisor}</p>}
          </div>
        </div>

        <div className="flex shrink-0 gap-3 border-t border-line bg-card p-4">
          <Button variant="outline" size="lg" className="flex-1" onClick={onClose} disabled={busy}>Jooji</Button>
          <Button size="lg" className="flex-[2]" disabled={!can} onClick={confirm} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Xaqiiji Lacag-bixinta'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
