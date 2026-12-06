import { useState } from 'react';
import { Landmark } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import type { Session } from '@/lib/types';
import { cn, fmt, fmtDate, fmtTime } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, inputCls, Label, MoneyField, Spinner, useLoad } from './common';

interface Row extends Session { cash: number; mobile: number; count: number; expected: number; countedCash?: number; difference?: number; closedAt?: number }

export function Shifts({ onChanged }: { onChanged: () => void }) {
  const { data, error, loading, reload } = useLoad<Row[]>('/admin/sessions', 15_000);
  const [sel, setSel] = useState<Row | null>(null);
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;
  const order = { closing_requested: 0, open: 1, closed: 2 };
  const rows = data.slice().sort((a, b) => order[a.status] - order[b.status] || b.startedAt - a.startedAt);
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-bold">Shiftiyada Sanduuqa</h1><p className="text-sm text-muted">Tiri kaashka dhabta ah, kadibna oggolaado xidhidda shiftiga.</p></div>
      {rows.length === 0 ? <Card><Empty icon={Landmark} title="Weli shift ma jiro" text="Shiftiga wuxuu furmaa marka kaashiye galo nidaamka." /></Card> : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((s) => (
            <Card key={s.id} className={cn('p-4', s.status === 'closing_requested' && 'border-amber-300 ring-1 ring-amber-200')}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-bold">{s.cashierName}</p><p className="text-xs text-muted">{fmtDate(s.startedAt)} {fmtTime(s.startedAt)}</p></div>
                <Badge tone={s.status === 'open' ? 'green' : s.status === 'closing_requested' ? 'amber' : 'slate'}>{s.status === 'open' ? 'Furan' : s.status === 'closing_requested' ? 'Xidhid la codsaday' : 'La xidhay'}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted">Furitaan</dt><dd className="text-right font-semibold tabular-nums">{fmt(s.openingCash)}</dd>
                <dt className="text-muted">Kaash ({s.count} iib)</dt><dd className="text-right font-semibold tabular-nums">{fmt(s.cash)}</dd>
                <dt className="text-muted">Mobile</dt><dd className="text-right font-semibold tabular-nums">{fmt(s.mobile)}</dd>
                <dt className="text-muted">La filayo</dt><dd className="text-right font-bold tabular-nums text-primary-ink">{fmt(s.expected)}</dd>
                {s.status === 'closed' && <><dt className="text-muted">La tiray</dt><dd className="text-right font-semibold tabular-nums">{fmt(s.countedCash ?? 0)}</dd>
                  <dt className="text-muted">Farqi</dt><dd className={cn('text-right font-bold tabular-nums', (s.difference ?? 0) < 0 ? 'text-danger' : (s.difference ?? 0) > 0 ? 'text-amber-600' : 'text-success')}>{(s.difference ?? 0) > 0 ? '+' : ''}{fmt(s.difference ?? 0)}</dd></>}
              </dl>
              {s.status !== 'closed' && <Button variant={s.status === 'closing_requested' ? 'default' : 'outline'} className="mt-4 w-full" onClick={() => setSel(s)}>Xidh shiftiga</Button>}
            </Card>
          ))}
        </div>
      )}
      <CloseDialog row={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); void reload(); onChanged(); }} />
    </div>
  );
}

function CloseDialog({ row, onClose, onDone }: { row: Row | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [counted, setCounted] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const diff = row ? counted - row.expected : 0;
  const submit = async () => {
    if (!row || busy) return;
    setBusy(true);
    try { await call(`/admin/sessions/${row.id}/close`, 'POST', { countedCash: counted, note }); toast('Shiftiga waa la xidhay.', 'success'); setCounted(0); setNote(''); onDone(); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent title="Xidh shiftiga" description={row ? `${row.cashierName} - ${fmtTime(row.startedAt)}` : undefined} size="sm">
        {row && (
          <div className="space-y-4 p-5">
            <div className="rounded-2xl bg-primary-50 p-3 text-center"><p className="text-xs text-primary-ink">Kaashka la filayo</p><p className="text-2xl font-extrabold tabular-nums text-primary-ink">{fmt(row.expected)}</p></div>
            <div><Label htmlFor="cc">Kaashka dhabta ah ee la tiray</Label><MoneyField id="cc" value={counted} onChange={setCounted} /></div>
            {counted > 0 && <p className={cn('rounded-xl p-3 text-sm font-semibold', diff === 0 ? 'bg-primary-50 text-primary-ink' : diff < 0 ? 'bg-red-50 text-danger' : 'bg-amber-50 text-amber-700')}>
              {diff === 0 ? 'Kaashku waa sax.' : diff < 0 ? `Kaash ayaa yar: ${fmt(-diff)}` : `Kaash ayaa dheeraad ah: ${fmt(diff)}`}</p>}
            <div><Label htmlFor="nt">Fiiro gaar ah (ikhtiyaar)</Label><input id="nt" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={inputCls} /></div>
            <div className="flex gap-3"><Button variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Jooji</Button>
              <Button className="flex-1" onClick={submit} disabled={busy || counted <= 0}>Oggolaaw oo xidh</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
