import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { downloadPdf } from '@/lib/receipt';
import { usePrint } from '@/lib/usePrint';

// Rasiid kasta (iib, amaah, bixin deyn) wuxuu isticmaalaa isla shaashadan.
export interface Slip { lines: string[]; title: string; subtitle?: string; pdfName: string; drawer?: boolean; ref?: string; closeLabel?: string }

export function ReceiptDialog({ slip, onClose }: { slip: Slip | null; onClose: () => void }) {
  const print = usePrint();
  const [kicked, setKicked] = useState(false);
  useEffect(() => setKicked(false), [slip]);
  return (
    <Dialog open={!!slip} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={slip?.title ?? ''} description={slip?.subtitle} size="sm" fullOnMobile>
        {slip && (<>
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 p-4">
            <pre aria-label="Rasiidka" className="mx-auto w-fit max-w-full overflow-x-auto rounded-lg bg-[#ffffff] p-4 font-mono text-[11px] leading-snug text-[#0f172a] shadow-soft sm:text-xs">{slip.lines.join('\n')}</pre>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-line p-4">
            <Button size="lg" className="h-12" onClick={() => { void print(slip.lines, { drawer: !!slip.drawer && !kicked, ref: slip.ref }); setKicked(true); }}><Printer className="h-5 w-5" />Daabac</Button>
            <Button size="lg" variant="outline" className="h-12" onClick={() => downloadPdf(slip.lines, slip.pdfName)}><Download className="h-5 w-5" />PDF</Button>
            <Button variant="ghost" className="col-span-2" onClick={onClose}>{slip.closeLabel ?? 'Xidh'}</Button>
          </div>
        </>)}
      </DialogContent>
    </Dialog>
  );
}
