import { useState } from 'react';
import { AlertTriangle, Receipt } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import { usePOS } from '@/state/pos';
import { downloadPdf, receiptLines } from '@/lib/receipt';
import { usePrint } from '@/lib/usePrint';
import { Download, Printer } from 'lucide-react';
import type { Sale } from '@/lib/types';
import { cn, fmt, fmtDate, fmtTime } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, Spinner, useLoad } from './common';

type S = Sale & { reviewReasons?: string[]; reviewed?: boolean; customerName?: string };

export function SalesReview({ onChanged }: { onChanged: () => void }) {
  const { settings } = usePOS();
  const toast = useToast();
  const print = usePrint();
  const { data, error, loading, reload } = useLoad<S[]>('/admin/sales?limit=150', 20_000);
  const [only, setOnly] = useState(false);
  const [sel, setSel] = useState<S | null>(null);
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;
  const rows = only ? data.filter((s) => s.needsReview && !s.reviewed) : data;
  const mark = async (s: S) => { try { await call(`/admin/sales/${s.id}/review`, 'POST'); toast('Iibka waa la calaamadeeyay.', 'success'); setSel(null); void reload(); onChanged(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Iibab</h1><p className="text-sm text-muted">Iibabkii ugu dambeeyay. Kuwa qiimo ama kayd ku kala duwan waa la calaamadeeyaa.</p></div>
        <div className="flex gap-2"><Button variant={only ? 'outline' : 'default'} size="sm" onClick={() => setOnly(false)}>Dhammaan</Button><Button variant={only ? 'default' : 'outline'} size="sm" onClick={() => setOnly(true)}>Dib-u-eegis</Button></div>
      </div>
      <Card>{rows.length === 0 ? <Empty icon={Receipt} title={only ? 'Dib-u-eegis looma baahna' : 'Weli iib ma jiro'} /> : (
        <ul className="divide-y divide-line">{rows.map((s) => (
          <li key={s.id}><button onClick={() => setSel(s)} className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.receiptNo}</p>
              <p className="text-xs text-muted">{fmtDate(s.createdAt)} {fmtTime(s.createdAt)} - {s.cashierName} - {s.methodLabel}{s.customerName ? ` - ${s.customerName}` : ''}</p></div>
            {s.needsReview && <Badge tone={s.reviewed ? 'slate' : 'amber'}>{s.reviewed ? 'La eegay' : 'Dib u eeg'}</Badge>}
            <span className="font-bold tabular-nums">{fmt(s.total)}</span></button></li>
        ))}</ul>)}</Card>
      <Dialog open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DialogContent title="Faahfaahinta iibka" description={sel?.receiptNo} size="sm" fullOnMobile>
          {sel && (<>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-100 p-4">
              {sel.needsReview && !!sel.reviewReasons?.length && (
                <div className={cn('rounded-xl border p-3 text-sm', sel.reviewed ? 'border-line bg-card text-muted' : 'border-amber-200 bg-amber-50 text-amber-800')}>
                  <p className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" />Sababaha dib-u-eegista</p>
                  <ul className="list-disc space-y-0.5 pl-5">{sel.reviewReasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>)}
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
