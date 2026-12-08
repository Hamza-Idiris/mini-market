import { AlertTriangle, ChevronRight, Users } from 'lucide-react';
import { usePOS } from '@/state/pos';
import { Card, ErrorBox, Spinner, Stat, type Summary, Empty } from './common';
import { fmt, fmtQty } from '@/lib/utils';

export function Dashboard({ summary: s, loading, error, onRetry, go }: { summary: Summary | null; loading: boolean; error: string; onRetry: () => void; go: (t: string) => void }) {
  const { settings } = usePOS();
  if (error && !s) return <ErrorBox message={error} onRetry={onRetry} />;
  if (loading || !s) return <Spinner />;
  const methodMap = new Map((s.byMethod ?? []).map((m) => [m.id, m]));
  const methodCards = [
    ...settings.paymentMethods.map((m) => ({
      id: m.id,
      label: m.label,
      total: methodMap.get(m.id)?.total ?? 0,
      count: methodMap.get(m.id)?.count ?? 0,
    })),
    { id: 'credit', label: 'Amaah', total: methodMap.get('credit')?.total ?? s.credit, count: methodMap.get('credit')?.count ?? 0 },
  ];
  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-bold">Guudmar</h1><p className="text-sm text-muted">Xaaladda dukaanka maanta. Xogta waa la cusboonaysiiyaa 15 ilbiriqsi kasta.</p></div>

      {(s.closingRequests > 0 || s.needsReview > 0) && (
        <div className="space-y-2">
          {s.closingRequests > 0 && <button onClick={() => go('shifts')} className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm font-semibold text-amber-800"><AlertTriangle className="h-5 w-5 shrink-0" /><span className="flex-1">{s.closingRequests} shift ayaa codsaday xidhid.</span><ChevronRight className="h-5 w-5" /></button>}
          {s.needsReview > 0 && <button onClick={() => go('sales')} className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm font-semibold text-amber-800"><AlertTriangle className="h-5 w-5 shrink-0" /><span className="flex-1">{s.needsReview} iib ayaa dib-u-eegis u baahan.</span><ChevronRight className="h-5 w-5" /></button>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Iibka maanta" value={fmt(s.revenue)} hint={`${s.count} iib`} tone="good" />
        <Stat label="Faa'iidada (qiyaas)" value={fmt(s.profit)} />
        <Stat label="Kaash" value={fmt(s.cash)} />
        <Stat label="Lacag mobile" value={fmt(s.mobile)} />
        <Stat label="Amaah maanta" value={fmt(s.credit)} />
        <Stat label="Deynta la sugayo" value={fmt(s.receivables)} tone={s.receivables > 0 ? 'warn' : undefined} />
        <Stat label="Shiftiyo furan" value={String(s.openSessions)} />
        <Stat label="Dib-u-eegis" value={String(s.needsReview)} tone={s.needsReview > 0 ? 'bad' : undefined} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-bold text-muted">Lacagaha Maanta Soo Galay (Habka Lacag-bixinta)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {methodCards.map((m) => (
            <Stat key={m.id} label={m.label} value={fmt(m.total)} hint={`${m.count} iib`} />
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Kaashiyayaasha maanta</h2>
          {s.byCashier.length === 0 ? <Empty icon={Users} title="Weli iib ma jiro" text="Iibabka kaashiyayaasha ayaa halkan ka soo muuqan doona." /> : (
            <ul className="divide-y divide-line">{s.byCashier.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-3"><span className="text-sm font-semibold">{c.name}<span className="ml-2 text-xs font-normal text-muted">{c.count} iib</span></span><span className="font-bold tabular-nums">{fmt(c.total)}</span></li>
            ))}</ul>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Badeecooyin yaryar / dhamaaday</h2>
          {s.lowStock.length === 0 ? <p className="py-8 text-center text-sm text-muted">Dhammaan badeecooyinka kaydkoodu waa ku filan yahay.</p> : (
            <ul className="divide-y divide-line">{s.lowStock.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5 text-sm"><span className="font-medium">{p.name}</span>
                <span className={p.stock <= 0 ? 'font-bold text-danger' : 'font-bold text-amber-600'}>{p.stock <= 0 ? 'Dhamaaday' : `${fmtQty(p.stock)} ${p.baseUnit}`}</span></li>
            ))}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
