import { CheckCircle2, CloudOff, Printer, Receipt, AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { usePOS } from '@/state/pos';
import type { Sale } from '@/lib/types';
import { SO } from '@/lib/so';
import { fmt, fmtTime } from '@/lib/utils';

export function MySalesDialog({ open, onClose, onReceipt }: { open: boolean; onClose: () => void; onReceipt: (s: Sale) => void }) {
  const { sales, session } = usePOS();
  const mine = sales.filter((s) => session && s.sessionId === session.id).sort((a, b) => b.createdAt - a.createdAt);
  const sum = mine.reduce((a, s) => a + s.total, 0);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Iibkayga" description={`${mine.length} iib - ${fmt(sum)} (shiftigan)`} size="lg" fullOnMobile>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {mine.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center"><span className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-50 text-primary"><Receipt className="h-7 w-7" /></span>
              <p className="font-bold">Weli iib ma jiro</p><p className="mt-1 text-sm text-muted">Iibabka aad samayso waxay halkan ka muuqan doonaan.</p></div>
          ) : (
            <ul className="space-y-2">
              {mine.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{s.receiptNo}</p>
                    <p className="text-xs text-muted">{fmtTime(s.createdAt)} - {s.items.length} badeeco - {s.methodLabel}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs">
                      {s.syncError ? <><AlertTriangle className="h-3.5 w-3.5 text-danger" /><span className="text-danger">La diiday: {s.syncError}</span></>
                        : s.synced ? <><CheckCircle2 className="h-3.5 w-3.5 text-success" /><span className="text-muted">Waa la synchronize-gareeyay</span></>
                        : <><CloudOff className="h-3.5 w-3.5 text-warning" /><span className="text-amber-700">{SO.notSynced}</span></>}
                    </p>
                  </div>
                  <p className="text-base font-extrabold tabular-nums">{fmt(s.total)}</p>
                  <Button variant="outline" size="icon" aria-label="Dib u daabac rasiidka" onClick={() => onReceipt(s)}><Printer className="h-5 w-5" /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
