import { useEffect, useState } from 'react';
import { KeyRound, UserPlus, Users } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import { usePOS } from '@/state/pos';
import { Backups } from './Backups';
import { PrinterPanel } from './PrinterPanel';
import { Badge, Card, Empty, ErrorBox, inputCls, Label, Spinner, useLoad } from './common';

interface U { id: string; code: string; name: string; role: 'cashier' | 'supervisor'; active: boolean }

export function UsersAdmin() {
  const { auth } = usePOS();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad<U[]>('/admin/users');
  const [dlg, setDlg] = useState<{ mode: 'new' } | { mode: 'pin'; u: U } | null>(null);
  const toggle = async (u: U) => { try { await call(`/admin/users/${u.id}`, 'PUT', { active: !u.active }); void reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Nidaamka</h1><p className="text-sm text-muted">Isticmaalayaasha, daabacaha/sanduuqa iyo kaydka xogta (backup).</p></div>
        <Button onClick={() => setDlg({ mode: 'new' })}><UserPlus className="h-4 w-4" />Kaashiye cusub</Button>
      </div>
      <Card>{data.length === 0 ? <Empty icon={Users} title="Isticmaale ma jiro" /> : (
        <ul className="divide-y divide-line">{data.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-ink">{u.name.slice(0, 1)}</span>
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{u.name}</p><p className="text-xs text-muted">{u.role === 'supervisor' ? 'Supervisor' : 'Kaashiye'} - {u.code}</p></div>
            <Badge tone={u.active ? 'green' : 'slate'}>{u.active ? 'Firfircoon' : 'La hakiyay'}</Badge>
            <Button variant="outline" size="sm" onClick={() => setDlg({ mode: 'pin', u })}><KeyRound className="h-4 w-4" />PIN</Button>
            {u.id !== auth?.user.id && <Button variant="ghost" size="sm" onClick={() => toggle(u)}>{u.active ? 'Hakad' : 'Hawlgeli'}</Button>}
          </li>))}</ul>)}</Card>
      <PrinterPanel />
      <Backups />
      <UserDialog dlg={dlg} onClose={() => setDlg(null)} onDone={() => { setDlg(null); void reload(); }} />
    </div>
  );
}

function UserDialog({ dlg, onClose, onDone }: { dlg: { mode: 'new' } | { mode: 'pin'; u: U } | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(''); const [pin, setPin] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { setName(''); setPin(''); }, [dlg]);
  const save = async () => {
    if (!dlg) return; setBusy(true);
    try {
      if (dlg.mode === 'new') await call('/admin/users', 'POST', { name, pin }); else await call(`/admin/users/${dlg.u.id}`, 'PUT', { pin });
      toast(dlg.mode === 'new' ? 'Kaashiyaha waa la daray.' : 'PIN-ka waa la beddelay.', 'success'); onDone();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!dlg} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={dlg?.mode === 'new' ? 'Kaashiye cusub' : `Beddel PIN - ${dlg?.mode === 'pin' ? dlg.u.name : ''}`} size="sm">
        <div className="space-y-4 p-5">
          {dlg?.mode === 'new' && <div><Label htmlFor="un">Magaca</Label><input id="un" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoFocus /></div>}
          <div><Label htmlFor="up">PIN (4 lambar)</Label><input id="up" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" className={inputCls} /></div>
          <Button className="w-full" disabled={busy || pin.length !== 4 || (dlg?.mode === 'new' && !name.trim())} onClick={save}>Kaydi</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
