import { useState } from 'react';
import { DatabaseBackup, Download, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { call, download, errMsg } from '@/lib/api';
import { fmtDate, fmtTime } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, Spinner, useLoad } from './common';

interface Info { dir: string; everyHours: number; keep: number; backups: { name: string; size: number; createdAt: number; kind: 'auto' | 'manual' }[] }
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function Backups() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad<Info>('/admin/backups', 30_000);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { await call('/admin/backups', 'POST'); toast('Backup waa la sameeyay.', 'success'); void reload(); }
    catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  const get = async (name: string) => { try { await download(`/admin/backups/${name}`, name); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <div className="space-y-3 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">Kaydka Xogta (Backup)</h2>
          <p className="text-sm text-muted">{data ? `Waxaa si toos ah loo sameeyaa kasta ${data.everyHours} saacadood, waxaana la hayaa ${data.keep} ugu dambeeyay.` : 'Nuqulka amniga ee xogta dukaanka.'}</p></div>
        <Button onClick={make} disabled={busy}><DatabaseBackup className="h-4 w-4" />Samee backup hadda</Button>
      </div>
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Backup-ka ku jira isla kombiyuutarka server-ka kuma filna haddii kombiyuutarku wax ku dhaco. <strong>Soo deji backup-ka bil kasta</strong> oo ku kaydi USB ama kombiyuutar kale.
          {data && <> Meesha uu ku jiro: <code className="break-all rounded bg-card px-1">{data.dir}</code></>}</p>
      </div>
      <Card>
        {loading ? <Spinner /> : error && !data ? <ErrorBox message={error} onRetry={reload} /> : !data?.backups.length ? <Empty icon={DatabaseBackup} title="Weli backup ma jiro" /> : (
          <ul className="divide-y divide-line">{data.backups.slice(0, 15).map((b) => (
            <li key={b.name} className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
              <div className="min-w-0 flex-1 basis-48"><p className="truncate text-sm font-semibold">{fmtDate(b.createdAt)} {fmtTime(b.createdAt)}</p><p className="truncate text-xs text-muted">{b.name} - {size(b.size)}</p></div>
              <Badge tone={b.kind === 'manual' ? 'green' : 'slate'}>{b.kind === 'manual' ? 'Gacan' : 'Toos'}</Badge>
              <Button variant="outline" size="sm" onClick={() => get(b.name)}><Download className="h-4 w-4" />Soo deji</Button>
            </li>))}</ul>)}
      </Card>
      <p className="text-xs text-muted">Dib-u-celinta waxaa lagu sameeyaa terminal (si ammaan ah): jooji server-ka, kadibna <code className="rounded bg-slate-100 px-1">npm run restore -- magaca-faylka.sqlite</code>.</p>
    </div>
  );
}
