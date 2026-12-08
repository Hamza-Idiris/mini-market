import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { ApiError, call } from '@/lib/api';
import { usePOS } from '@/state/pos';
import { cn, parseMoney } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function useLoad<T>(path: string | null, poll = 0) {
  const { logout } = usePOS();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!path);
  const load = useCallback(async () => {
    if (!path) return;
    try { setData(await call<T>(path)); setError(''); }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) { logout(); return; }
      setError(e instanceof ApiError ? e.message : 'Server-ka lama gaari karo. Hubi xidhiidhka shabakadda.');
    } finally { setLoading(false); }
  }, [path, logout]);
  useEffect(() => {
    setData(null); setLoading(!!path); void load();
    if (!poll || !path) return;
    const t = setInterval(() => void load(), poll);
    return () => clearInterval(t);
  }, [load, poll, path]);
  return { data, error, loading, reload: load };
}

export interface Summary {
  revenue: number; profit: number; count: number; cash: number; mobile: number; credit: number; receivables: number;
  openSessions: number; closingRequests: number; needsReview: number;
  byCashier: { id: string; name: string; count: number; total: number }[];
  byMethod?: { id: string; label: string; count: number; total: number }[];
  lowStock: { id: string; name: string; stock: number; lowStock: number; baseUnit: string }[];
}

export const Spinner = () => <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50 p-8 text-center" role="alert">
      <AlertTriangle className="mb-2 h-8 w-8 text-danger" /><p className="font-semibold text-danger">{message}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>Isku day mar kale</Button>}
    </div>
  );
}

export const Empty = ({ icon: I, title, text }: { icon: typeof Loader2; title: string; text?: string }) => (
  <div className="flex flex-col items-center px-6 py-14 text-center"><span className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-50 text-primary"><I className="h-7 w-7" /></span>
    <p className="font-bold">{title}</p>{text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}</div>
);

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('rounded-2xl border border-line bg-card shadow-soft', className)}>{children}</div>;

const TONES = { green: 'bg-primary-50 text-primary-ink', amber: 'bg-amber-100 text-amber-700', red: 'bg-red-100 text-danger', slate: 'bg-slate-100 text-muted' };
export const Badge = ({ tone = 'slate', children }: { tone?: keyof typeof TONES; children: ReactNode }) => <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', TONES[tone])}>{children}</span>;

export function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: 'warn' | 'bad' | 'good'; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn('mt-1 text-2xl font-extrabold tracking-tight tabular-nums', tone === 'warn' && 'text-amber-600', tone === 'bad' && 'text-danger', tone === 'good' && 'text-primary-ink')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export const Label = ({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) => <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">{children}</label>;
export const inputCls = 'h-11 w-full rounded-xl border border-line bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-slate-50';

export function MoneyField({ id, value, onChange, disabled, placeholder = '0.00' }: { id?: string; value: number; onChange: (cents: number) => void; disabled?: boolean; placeholder?: string }) {
  const fmtv = (v: number) => (v ? (v / 100).toFixed(2) : '');
  const [t, setT] = useState(fmtv(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setT(fmtv(value)); }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
      <input id={id} value={t} disabled={disabled} inputMode="decimal" placeholder={placeholder}
        onFocus={() => (focused.current = true)}
        onChange={(e) => { const v = e.target.value.replace(/[^0-9.,]/g, ''); setT(v); onChange(parseMoney(v)); }}
        onBlur={() => { focused.current = false; setT(fmtv(value)); }}
        className={cn(inputCls, 'pl-7 tabular-nums')} />
    </div>
  );
}
