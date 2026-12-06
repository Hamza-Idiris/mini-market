import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, CloudOff, Landmark, Loader2, LogOut, Receipt, RefreshCw, Store, Wifi, WifiOff } from 'lucide-react';
import { usePOS } from '@/state/pos';
import { SO } from '@/lib/so';
import { cn, fmtDay, fmtTime } from '@/lib/utils';
import { Popover } from '@/components/ui/popover';
import { ThemeToggle } from './ThemeToggle';

interface Props { onRegister: () => void; onSales: () => void; onLogout: () => void }

export function TopBar({ onRegister, onSales, onLogout }: Props) {
  const { auth, settings, online, pending, syncing, syncNow, session, products } = usePOS();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);

  const low = products.filter((p) => p.stock > 0 && p.stock <= p.lowStock);
  const out = products.filter((p) => p.stock <= 0);
  const notes: { icon: typeof Bell; tone: string; text: string }[] = [];
  if (!online) notes.push({ icon: WifiOff, tone: 'text-danger', text: `${SO.offline} Iibku wuu sii socon karaa.` });
  if (pending > 0) notes.push({ icon: CloudOff, tone: 'text-warning', text: `${pending} iib ayaa sugaya synchronize.` });
  if (session?.status === 'closing_requested') notes.push({ icon: Landmark, tone: 'text-warning', text: 'Codsiga xidhidda shiftiga wuxuu sugayaa Supervisor-ka.' });
  if (out.length) notes.push({ icon: AlertTriangle, tone: 'text-danger', text: `${out.length} badeeco ayaa dhamaaday.` });
  if (low.length) notes.push({ icon: AlertTriangle, tone: 'text-warning', text: `${low.length} badeeco ayaa yaraanaya: ${low.slice(0, 3).map((p) => p.name).join(', ')}${low.length > 3 ? '...' : ''}` });

  const open = session?.status === 'open';
  return (
    <header className="z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-card px-3 shadow-sm lg:px-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><Store className="h-5 w-5" /></div>
        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-sm font-bold leading-tight">{settings.shopName}</p>
          <p className="text-xs leading-tight text-muted">POS Kaashiyaha</p>
        </div>
      </div>

      <div className="mx-auto hidden text-center md:block">
        <p className="text-sm font-semibold tabular-nums">{fmtTime(now)}</p>
        <p className="text-xs text-muted">{fmtDay(now)}</p>
      </div>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2 md:ml-0">
        <button onClick={onRegister} title="Sanduuqa lacagta" className={cn('flex h-10 items-center gap-2 rounded-xl border px-2.5 text-xs font-semibold transition hover:bg-slate-50', open ? 'border-primary-200 bg-primary-50 text-primary-ink' : 'border-amber-200 bg-amber-50 text-amber-700')}>
          <Landmark className="h-4 w-4" /><span className="hidden lg:inline">Sanduuqa: {open ? 'Furan' : session ? 'Xidhid la codsaday' : 'Ma furna'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <span title={online ? SO.online : SO.offline} className={cn('flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold', online ? 'bg-primary-50 text-primary-ink' : 'bg-red-50 text-danger')}>
            {online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}<span className="hidden xl:inline">{online ? SO.online : SO.offline}</span>
          </span>
          <button onClick={syncNow} title={pending > 0 ? SO.notSynced : SO.saved} className={cn('flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition', pending > 0 ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' : 'bg-slate-50 text-muted hover:bg-slate-100')}>
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : pending > 0 ? <RefreshCw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4 text-success" />}
            <span className="hidden 2xl:inline">{pending > 0 ? `${SO.notSynced} (${pending})` : SO.saved}</span>
            {pending > 0 && <span className="2xl:hidden">{pending}</span>}
          </button>
        </div>

        <ThemeToggle />
        <button onClick={onSales} title="Iibkayga" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-slate-100 hover:text-ink"><Receipt className="h-5 w-5" /></button>

        <Popover trigger={(toggle) => (
          <button onClick={toggle} title="Ogeysiisyada" className="relative flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-slate-100 hover:text-ink">
            <Bell className="h-5 w-5" />
            {notes.length > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{notes.length}</span>}
          </button>
        )}>
          {() => (
            <div className="p-2">
              <p className="px-3 py-2 text-sm font-bold">Ogeysiisyo</p>
              {notes.length === 0 && <p className="px-3 pb-3 text-sm text-muted">Ogeysiis cusub ma jiro.</p>}
              {notes.map((n, i) => (
                <div key={i} className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm"><n.icon className={cn('mt-0.5 h-4 w-4 shrink-0', n.tone)} /><span>{n.text}</span></div>
              ))}
            </div>
          )}
        </Popover>

        <div className="ml-1 hidden items-center gap-2 border-l border-line pl-3 sm:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-ink">{auth?.user.name.slice(0, 1)}</span>
          <div className="hidden leading-tight lg:block"><p className="text-sm font-semibold">{auth?.user.name}</p><p className="text-xs text-muted">Kaashiye</p></div>
        </div>
        <button onClick={onLogout} title="Ka bax" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-red-50 hover:text-danger"><LogOut className="h-5 w-5" /></button>
      </div>
    </header>
  );
}
