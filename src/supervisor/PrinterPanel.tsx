import { useEffect, useState } from 'react';
import { Printer, Vault } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, errMsg } from '@/lib/api';
import { usePOS } from '@/state/pos';
import { fmtDate, fmtTime } from '@/lib/utils';
import { Card, ErrorBox, inputCls, Label, Spinner, useLoad } from './common';

interface Cfg { mode: 'off' | 'network' | 'system'; host: string; port: number; name: string; paperWidth: 58 | 80; autoPrint: boolean; openDrawer: boolean }
interface Ev { at: number; userName: string; detail: string }

export function PrinterPanel() {
  const toast = useToast();
  const { syncNow } = usePOS();
  const { data, error, loading, reload } = useLoad<Cfg>('/admin/printer');
  const ev = useLoad<Ev[]>('/admin/audit?action=drawer', 30_000);
  const [f, setF] = useState<Cfg | null>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (data) setF(data); }, [data]);
  if (error && !data) return <div className="pt-4"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !f) return <Spinner />;
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast(ok, 'success'); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); }
  };
  const save = () => act('save', async () => { await call('/admin/printer', 'PUT', f); await syncNow(); void reload(); }, 'Habaynta daabacaha waa la kaydiyay.');
  return (
    <div className="space-y-3 pt-4">
      <div><h2 className="text-lg font-bold">Daabacaha iyo Sanduuqa Lacagta</h2>
        <p className="text-sm text-muted">Daabacaad thermal toos ah (ESC/POS) iyo furista sanduuqa lacagta marka iib kaash ah la dhammeeyo.</p></div>
      <Card className="space-y-4 p-4">
        <div><Label htmlFor="pm">Habka daabacaadda</Label>
          <select id="pm" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as Cfg['mode'] })} className={inputCls}>
            <option value="off">Browser kaliya (daaqadda daabacaadda caadiga ah)</option>
            <option value="network">Daabacaha shabakadda (LAN / WiFi, IP)</option>
            <option value="system">Daabacaha nidaamka (USB ku xidhan kombiyuutarka server-ka)</option>
          </select></div>
        {f.mode === 'network' && (
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <div><Label htmlFor="ph">IP-ga daabacaha</Label><input id="ph" value={f.host} onChange={(e) => setF({ ...f, host: e.target.value })} placeholder="192.168.1.50" inputMode="decimal" className={inputCls} /></div>
            <div><Label htmlFor="pp">Port</Label><input id="pp" value={f.port} onChange={(e) => setF({ ...f, port: Number(e.target.value.replace(/\D/g, '')) || 0 })} inputMode="numeric" className={inputCls} /></div>
          </div>)}
        {f.mode === 'system' && (
          <div><Label htmlFor="pn">Magaca daabacaha (sida uu ugu qoran yahay Windows/CUPS)</Label>
            <input id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="POS-80" className={inputCls} />
            <p className="mt-1 text-xs text-muted">Windows: daabacaha waa in la "Share" gareeyaa isla magacan. Linux/macOS: magaca CUPS (lpstat -p).</p></div>)}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="pw">Ballaarka warqadda</Label>
            <select id="pw" value={f.paperWidth} onChange={(e) => setF({ ...f, paperWidth: Number(e.target.value) as 58 | 80 })} className={inputCls}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></div>
          <div className="flex flex-col justify-end gap-1 text-sm font-medium">
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" disabled={f.mode === 'off'} checked={f.autoPrint} onChange={(e) => setF({ ...f, autoPrint: e.target.checked })} className="h-5 w-5 accent-primary" />Daabac si toos ah marka iib dhammaado</label>
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" disabled={f.mode === 'off'} checked={f.openDrawer} onChange={(e) => setF({ ...f, openDrawer: e.target.checked })} className="h-5 w-5 accent-primary" />Fur sanduuqa lacagta (iibka kaash)</label>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={!!busy}>Kaydi</Button>
          <Button variant="outline" disabled={!!busy || data?.mode === 'off'} onClick={() => act('test', () => call('/admin/printer/test', 'POST'), 'Boggii tijaabada waa la diray.')}><Printer className="h-4 w-4" />Tijaabi daabacaadda</Button>
          <Button variant="outline" disabled={!!busy || data?.mode === 'off'} onClick={() => act('drawer', async () => { await call('/admin/printer/drawer', 'POST'); void ev.reload(); }, 'Sanduuqa waa la furay.')}><Vault className="h-4 w-4" />Fur sanduuqa</Button>
        </div>
        <p className="text-xs text-muted">Marka aad badesho habka ama IP-ga, ku dhufo "Kaydi" kadibna "Tijaabi". Tijaabada waxay u baahan tahay daabacaha oo shidan.</p>
      </Card>
      <Card className="p-4">
        <h3 className="mb-1 text-sm font-bold">Furitaannadii ugu dambeeyay ee sanduuqa</h3>
        {!ev.data?.length ? <p className="py-4 text-center text-sm text-muted">Weli lama furin.</p> : (
          <ul className="divide-y divide-line text-sm">{ev.data.slice(0, 8).map((e, i) => (
            <li key={i} className="flex justify-between gap-3 py-2"><span className="font-medium">{e.userName}</span><span className="text-muted">{e.detail === 'gacan' ? 'gacan' : `rasiid ${e.detail}`} - {fmtDate(e.at)} {fmtTime(e.at)}</span></li>))}</ul>)}
      </Card>
    </div>
  );
}
