import { useState, type ReactNode } from 'react';
import { HandCoins, Landmark, LayoutDashboard, LogOut, Package, Receipt, ShieldCheck, Users } from 'lucide-react';
import { usePOS } from '@/state/pos';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLoad, type Summary } from './common';
import { Dashboard } from './Dashboard';
import { Shifts } from './Shifts';
import { Credit } from './Credit';
import { ProductsAdmin } from './ProductsAdmin';
import { SalesReview } from './SalesReview';
import { UsersAdmin } from './UsersAdmin';

type Tab = 'home' | 'shifts' | 'credit' | 'products' | 'sales' | 'users';

export function SupervisorApp() {
  const { auth, logout, settings } = usePOS();
  const [tab, setTab] = useState<Tab>('home');
  const sum = useLoad<Summary>('/admin/summary', 15_000);
  const s = sum.data;
  const tabs: { id: Tab; label: string; icon: typeof Package; badge?: number }[] = [
    { id: 'home', label: 'Guudmar', icon: LayoutDashboard },
    { id: 'shifts', label: 'Shiftiyada', icon: Landmark, badge: s?.closingRequests },
    { id: 'credit', label: 'Amaahda', icon: HandCoins },
    { id: 'products', label: 'Badeeco', icon: Package },
    { id: 'sales', label: 'Iibab', icon: Receipt, badge: s?.needsReview },
    { id: 'users', label: 'Nidaam', icon: Users },
  ];
  const view: Record<Tab, ReactNode> = {
    home: <Dashboard summary={s} loading={sum.loading} error={sum.error} onRetry={sum.reload} go={(t) => setTab(t as Tab)} />,
    shifts: <Shifts onChanged={sum.reload} />,
    credit: <Credit onChanged={sum.reload} />,
    products: <ProductsAdmin />,
    sales: <SalesReview onChanged={sum.reload} />,
    users: <UsersAdmin />,
  };
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-ink lg:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-card lg:flex">
        <div className="flex items-center gap-3 border-b border-line p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white"><ShieldCheck className="h-5 w-5" /></div>
          <div className="min-w-0"><p className="truncate text-sm font-bold">{settings.shopName}</p><p className="text-xs text-muted">Maamulka - Supervisor</p></div>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Menu">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id}
              className={cn('flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold transition', tab === t.id ? 'bg-primary-50 text-primary-ink' : 'text-muted hover:bg-slate-50 hover:text-ink')}>
              <t.icon className="h-5 w-5" />{t.label}
              {!!t.badge && <span className="ml-auto rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">{t.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="mb-2 flex items-center gap-2.5 px-2"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-ink">{auth?.user.name.slice(0, 1)}</span>
            <div className="min-w-0 leading-tight"><p className="truncate text-sm font-semibold">{auth?.user.name}</p><p className="text-xs text-muted">Supervisor</p></div></div>
          <div className="mb-1 flex items-center justify-between px-3 py-1 text-sm font-semibold text-muted">Muuqaalka<ThemeToggle up /></div>
          <button onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted transition hover:bg-red-50 hover:text-danger"><LogOut className="h-5 w-5" />Ka bax</button>
        </div>
      </aside>

      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-card px-3 lg:hidden">
        <div className="flex items-center gap-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white"><ShieldCheck className="h-5 w-5" /></div><p className="text-sm font-bold">Maamulka</p></div>
        <div className="flex items-center"><ThemeToggle /><button onClick={logout} aria-label="Ka bax" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-red-50 hover:text-danger"><LogOut className="h-5 w-5" /></button></div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
        <div className="mx-auto max-w-6xl">{view[tab]}</div>
      </main>

      <nav className="grid shrink-0 grid-cols-6 border-t border-line bg-card lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label="Menu">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id}
            className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold', tab === t.id ? 'text-primary-ink' : 'text-muted')}>
            <t.icon className="h-5 w-5" /><span className="max-w-full truncate px-0.5">{t.label}</span>
            {!!t.badge && <span className="absolute right-3 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{t.badge}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}
