import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type Mode } from '@/state/theme';
import { Popover } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const OPTS: { id: Mode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Iftiin', icon: Sun },
  { id: 'dark', label: 'Madow', icon: Moon },
  { id: 'system', label: 'Nidaamka aaladda', icon: Monitor },
];

export function ThemeToggle({ className, up }: { className?: string; up?: boolean }) {
  const { mode, dark, setMode } = useTheme();
  const Icon = dark ? Moon : Sun;
  return (
    <Popover panelClass={cn('w-52', up && 'bottom-full top-auto mb-2 mt-0')}
      trigger={(toggle) => (
        <button onClick={toggle} title="Muuqaalka (Iftiin / Madow)" aria-label="Muuqaalka"
          className={cn('flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-slate-100 hover:text-ink', className)}>
          <Icon className="h-5 w-5" />
        </button>
      )}>
      {(close) => (
        <div className="p-1.5" role="menu">
          {OPTS.map((o) => (
            <button key={o.id} role="menuitemradio" aria-checked={mode === o.id} onClick={() => { setMode(o.id); close(); }}
              className={cn('flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold transition hover:bg-slate-50', mode === o.id ? 'text-primary-ink' : 'text-ink')}>
              <o.icon className="h-4 w-4" />{o.label}{mode === o.id && <Check className="ml-auto h-4 w-4" />}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
