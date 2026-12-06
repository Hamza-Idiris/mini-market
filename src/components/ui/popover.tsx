import { cn } from '@/lib/utils';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Popover({ trigger, children, panelClass }: {
  panelClass?: string; trigger: (toggle: () => void, open: boolean) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger(() => setOpen((o) => !o), open)}
      {open && (
        <div className={cn('absolute right-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-1.5rem))] animate-rise rounded-2xl border border-line bg-card shadow-pop', panelClass)}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
