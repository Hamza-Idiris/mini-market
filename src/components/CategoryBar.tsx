import { ALL, CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';

export function CategoryBar({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <nav aria-label="Qaybaha" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {[ALL, ...CATEGORIES].map((c) => {
        const on = c.id === value;
        return (
          <button key={c.id} onClick={() => onChange(c.id)} aria-pressed={on}
            className={cn('flex h-12 shrink-0 items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition',
              on ? 'border-primary bg-primary text-white shadow-sm' : 'border-line bg-card text-ink hover:border-primary/50 hover:bg-primary-50')}>
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', on ? 'bg-white/20' : c.tint)}><c.icon className="h-4 w-4" /></span>
            {c.label}
          </button>
        );
      })}
    </nav>
  );
}
