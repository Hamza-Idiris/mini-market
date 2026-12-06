import { useEffect, useState } from 'react';
import { Delete, Loader2, Lock, Store, WifiOff } from 'lucide-react';
import * as api from '@/lib/api';
import type { User } from '@/lib/types';
import { usePOS } from '@/state/pos';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from './ThemeToggle';

export function Login() {
  const { login, settings } = usePOS();
  const [users, setUsers] = useState<User[] | null>(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState<User | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api.users().then((u) => setUsers(u)).catch(() => setOffline(true));
  }, []);

  const submit = async (p: string) => {
    if (!sel || busy) return;
    setBusy(true); setErr('');
    try { await login(sel.id, p); }
    catch (e) { setErr(e instanceof api.ApiError ? e.message : 'Server-ka lama gaari karo. Hubi xidhiidhka shabakadda dukaanka.'); setPin(''); setBusy(false); }
  };
  const press = (d: string) => { if (busy || pin.length >= 4) return; const n = pin + d; setPin(n); setErr(''); if (n.length === 4) void submit(n); };

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-surface p-4">
      <div className="absolute right-3 top-3"><ThemeToggle /></div>
      <div className="w-full max-w-md animate-rise rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white"><Store className="h-6 w-6" /></div>
          <div><h1 className="text-xl font-bold">{settings.shopName}</h1><p className="text-sm text-muted">POS Kaashiyaha - Gal nidaamka</p></div>
        </div>

        {offline && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-danger"><WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            Internet ma jiro. Server-ka dukaanka lama gaari karo, markaa gelitaanka ma suurtagalna.</div>
        )}

        {!sel ? (
          <>
            <p className="mb-3 text-sm font-semibold text-muted">Dooro isticmaalaha</p>
            <div className="space-y-2">
              {users === null && !offline && <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
              {users?.map((u) => (
                <button key={u.id} onClick={() => setSel(u)} className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-line p-3 text-left transition hover:border-primary hover:bg-primary-50">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-ink">{u.name.slice(0, 1)}</span>
                  <span><span className="block font-semibold">{u.name}</span><span className="text-xs text-muted">{u.role === 'supervisor' ? 'Supervisor' : 'Kaashiye'} - {u.code}</span></span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-ink">{sel.name.slice(0, 1)}</span>
                <span className="font-semibold">{sel.name}</span></div>
              <Button variant="ghost" size="sm" onClick={() => { setSel(null); setPin(''); setErr(''); }}>Bedel</Button>
            </div>
            <p className="mb-3 flex items-center justify-center gap-2 text-sm text-muted"><Lock className="h-4 w-4" />Geli PIN-kaaga</p>
            <div className="mb-2 flex justify-center gap-3" aria-label="PIN">
              {[0, 1, 2, 3].map((i) => <span key={i} className={cn('h-3.5 w-3.5 rounded-full border-2 transition', i < pin.length ? 'border-primary bg-primary' : 'border-slate-300')} />)}
            </div>
            <p className="mb-3 h-5 text-center text-sm font-medium text-danger" role="alert">{err}</p>
            <div className="mx-auto grid max-w-[16rem] grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <Button key={d} variant="outline" className="h-14 text-xl" onClick={() => press(d)}>{d}</Button>)}
              <span />
              <Button variant="outline" className="h-14 text-xl" onClick={() => press('0')}>0</Button>
              <Button variant="ghost" className="h-14" aria-label="Tirtir" onClick={() => setPin((p) => p.slice(0, -1))}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Delete className="h-5 w-5" />}</Button>
            </div>
          </>
        )}
        {import.meta.env.DEV && <p className="mt-6 text-center text-xs text-muted">Horumarinta: Axmed 1234 - Faadumo 2345 - Supervisor 9999</p>}
      </div>
    </div>
  );
}
