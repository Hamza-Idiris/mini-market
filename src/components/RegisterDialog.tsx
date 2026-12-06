import { useState } from 'react';
import { Banknote, Clock, Landmark, Smartphone, User } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from './ConfirmDialog';
import { usePOS } from '@/state/pos';
import { useToast } from '@/components/ui/toast';
import { fmt, fmtDate, fmtTime } from '@/lib/utils';

export function RegisterDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, stats, requestClose, pending } = usePOS();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const status = session?.status === 'open' ? 'Furan' : session?.status === 'closing_requested' ? 'Xidhid la codsaday' : 'Ma furna';
  const Row = ({ icon: I, label, value, strong }: { icon: typeof User; label: string; value: string; strong?: boolean }) => (
    <div className="flex items-center justify-between gap-3 py-3"><span className="flex items-center gap-2.5 text-sm text-muted"><I className="h-4 w-4" />{label}</span><span className={strong ? 'text-lg font-extrabold tabular-nums text-primary-ink' : 'text-sm font-semibold tabular-nums'}>{value}</span></div>
  );
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent title="Sanduuqa Lacagta" description={`Xaaladda: ${status}`} size="sm">
          {session ? (
            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-5">
              <Row icon={User} label="Kaashiyaha" value={session.cashierName} />
              <Row icon={Clock} label="Bilowga shiftiga" value={`${fmtDate(session.startedAt)} ${fmtTime(session.startedAt)}`} />
              <Row icon={Landmark} label="Lacagta furitaanka" value={fmt(session.openingCash)} />
              <Row icon={Banknote} label={`Iibka kaash (${stats.count} iib)`} value={fmt(stats.cash)} />
              <Row icon={Smartphone} label="Lacag mobile" value={fmt(stats.mobile)} />
              <Row icon={Banknote} label="Kaashka la filayo" value={fmt(stats.expected)} strong />
            </div>
          ) : <p className="p-5 text-sm text-muted">Shiftiga weli lama helin. Ku xidh server-ka si sanduuqa loo furo.</p>}
          <div className="space-y-2 border-t border-line p-4">
            {pending > 0 && <p className="text-xs text-warning">{pending} iib weli lama synchronize-gareyn.</p>}
            <Button variant="outline" className="w-full" disabled={session?.status !== 'open'} onClick={() => setConfirm(true)}>Codso xidhidda shiftiga</Button>
            <p className="text-center text-xs text-muted">Tirinta kaashka iyo oggolaanshaha dhamaystiran waxaa sameeya Supervisor-ka.</p>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={confirm} title="Codso xidhidda shiftiga?" message="Marka aad codsato, iib cusub lama samayn karo ilaa Supervisor-ku oggolaado xidhidda shiftiga."
        confirmLabel="Codso" onCancel={() => setConfirm(false)}
        onConfirm={async () => { setConfirm(false); try { await requestClose(); toast('Codsiga waa la diray.', 'success'); } catch { toast('Codsiga lama dirin.', 'error'); } }} />
    </>
  );
}
