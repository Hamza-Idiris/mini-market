// Kaydka (backup) toos ah iyo gacan. Isticmaalaa SQLite online-backup API: waa ammaan inta server-ku shaqaynayo.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { BACKUP_DIR } from './db.js';

export const KEEP = Number(process.env.BACKUP_KEEP) || 40;
export const EVERY_HOURS = Number(process.env.BACKUP_EVERY_HOURS) || 6;
export const NAME_RE = /^pos-[\w.-]+\.sqlite$/;

export const verifyFile = (file) => {
  try {
    const d = new Database(file, { readonly: true, fileMustExist: true });
    try { return d.pragma('quick_check', { simple: true }) === 'ok'; } finally { d.close(); }
  } catch { return false; } // fayl aan database ahayn
};

export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((n) => NAME_RE.test(n)).map((name) => {
    const st = fs.statSync(path.join(BACKUP_DIR, name));
    return { name, size: st.size, createdAt: st.mtimeMs, kind: name.includes('-manual') ? 'manual' : 'auto' };
  }).sort((a, b) => b.createdAt - a.createdAt);
}

const prune = () => listBackups().slice(KEEP).forEach((b) => fs.rmSync(path.join(BACKUP_DIR, b.name), { force: true }));

export async function makeBackup(db, kind = 'auto') {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  const name = `pos-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${kind}.sqlite`;
  const file = path.join(BACKUP_DIR, name);
  await db.backup(file);
  const single = new Database(file); single.pragma('journal_mode = DELETE'); single.close(); // hal fayl oo keliya (ma jiraan -wal/-shm)
  if (!verifyFile(file)) { fs.rmSync(file, { force: true }); throw new Error('Backup-ku ma sax ahayn (quick_check). Waa la tirtiray.'); }
  prune();
  return listBackups().find((b) => b.name === name);
}

export function startAutoBackup(db) {
  const tick = async () => {
    const last = listBackups()[0];
    if (last && Date.now() - last.createdAt < EVERY_HOURS * 3600_000) return;
    try { const b = await makeBackup(db, 'auto'); console.log('Backup toos ah:', b.name); } catch (e) { console.error('Backup wuu fashilmay:', e.message); }
  };
  void tick();
  setInterval(tick, 10 * 60_000).unref();
}
