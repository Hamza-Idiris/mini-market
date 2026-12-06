import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

type Kind = 'success' | 'error' | 'info' | 'warning';
interface T { id: number; msg: string; kind: Kind }
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(Ctx);

const ICON = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
const COLOR = { success: 'text-success', error: 'text-danger', info: 'text-primary', warning: 'text-warning' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const n = useRef(0);
  const push = useCallback((msg: string, kind: Kind = 'info') => {
    const id = ++n.current;
    setItems((p) => [...p.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((p) => p.filter((x) => x.id !== id)), 2600);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-[70] flex flex-col items-center gap-2 px-3">
        {items.map((t) => {
          const I = ICON[t.kind];
          return (
            <div key={t.id} className="pointer-events-auto flex max-w-md animate-rise items-center gap-2.5 rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-medium shadow-pop">
              <I className={cn('h-5 w-5 shrink-0', COLOR[t.kind])} /> <span>{t.msg}</span>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
