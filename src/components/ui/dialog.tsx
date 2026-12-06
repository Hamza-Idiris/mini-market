import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;

interface Props {
  title: string; description?: string; children: ReactNode; className?: string;
  fullOnMobile?: boolean; size?: 'sm' | 'md' | 'lg';
}
export function DialogContent({ title, description, children, className, fullOnMobile, size = 'md' }: Props) {
  const max = size === 'sm' ? 'sm:max-w-sm' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 animate-fade bg-slate-900/50 backdrop-blur-[2px]" />
      <D.Content
        aria-describedby={undefined}
        className={cn(
          'fixed z-50 flex animate-fade flex-col overflow-hidden bg-card shadow-pop outline-none',
          fullOnMobile
            ? 'inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[92dvh] sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl'
            : 'left-1/2 top-1/2 max-h-[92dvh] w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl sm:w-full',
          max, className
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <D.Title className="truncate text-lg font-bold text-ink">{title}</D.Title>
            {description && <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description>}
          </div>
          <D.Close aria-label="Xidh" className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-slate-100 hover:text-ink">
            <X className="h-5 w-5" />
          </D.Close>
        </header>
        {children}
      </D.Content>
    </D.Portal>
  );
}
