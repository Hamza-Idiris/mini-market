import { useCallback } from 'react';
import { call, errMsg } from '@/lib/api';
import { printReceipt } from '@/lib/receipt';
import { usePOS } from '@/state/pos';
import { useToast } from '@/components/ui/toast';

// Daabacaad toos ah (thermal via server) haddii la habeeyay; haddii kale ama haddii ay fashilanto -> daabacaadda browser-ka.
export function usePrint() {
  const { settings } = usePOS();
  const toast = useToast();
  return useCallback(async (lines: string[], opts: { drawer?: boolean; ref?: string } = {}) => {
    const p = settings.printer;
    if (p && p.mode !== 'off') {
      try { await call('/print', 'POST', { lines, drawer: !!opts.drawer, ref: opts.ref }); toast('Rasiidka waa la daabacay.', 'success'); return; }
      catch (e) { toast(`${errMsg(e)} Daabacaadda browser-ka ayaa la furay.`, 'warning'); }
    }
    printReceipt(lines);
  }, [settings, toast]);
}
