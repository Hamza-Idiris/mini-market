// Isticmaal:  npm run backup            -> samee backup hadda
//             npm run restore -- <file> -> dib u celi (server-ka marka hore jooji!)
import fs from 'node:fs';
import path from 'node:path';
import { DB_FILE, openDb, BACKUP_DIR } from './db.js';
import { makeBackup, verifyFile } from './backup.js';

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'backup') {
  const db = openDb(); const b = await makeBackup(db, 'manual'); db.close();
  console.log('Backup waa la sameeyay:', path.join(BACKUP_DIR, b.name));
} else if (cmd === 'restore') {
  if (!arg) { console.error('Isticmaal: npm run restore -- <faylka backup-ka>'); process.exit(1); }
  const src = fs.existsSync(arg) ? arg : path.join(BACKUP_DIR, arg);
  if (!fs.existsSync(src)) { console.error('Faylka lama helin:', src); process.exit(1); }
  if (!verifyFile(src)) { console.error('Faylka backup-ka waa jiran yahay (quick_check wuu fashilmay). Dib-u-celin lama sameeyo.'); process.exit(1); }
  if (fs.existsSync(DB_FILE)) {
    const safe = `${DB_FILE}.before-restore-${Date.now()}`;
    fs.copyFileSync(DB_FILE, safe); console.log('Xogta hadda jirta waa la kaydiyay:', safe);
  }
  for (const ext of ['-wal', '-shm']) fs.rmSync(DB_FILE + ext, { force: true });
  fs.copyFileSync(src, DB_FILE);
  console.log('Dib-u-celinta waa dhammaatay. Bilow server-ka:  npm start');
} else { console.error('Amarro: backup | restore <file>'); process.exit(1); }
