import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props { open: boolean; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }
export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent title={title} size="sm">
        <p className="px-5 py-4 text-sm leading-relaxed text-muted">{message}</p>
        <div className="flex gap-3 border-t border-line p-4">
          <Button variant="outline" className="flex-1" onClick={onCancel}>Jooji</Button>
          <Button variant={danger ? 'danger' : 'default'} className="flex-1" autoFocus onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
