// Daabacaadda thermal (ESC/POS) iyo furista sanduuqa lacagta. Server-ka ayaa u gudbiya daabacaha.
// Habab: 'network' (IP:9100, daabacaha LAN/WiFi), 'system' (daabacaha USB ee Windows/Linux/macOS ee nidaamka ku jira).
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';

const ESC = 0x1b, GS = 0x1d;
export const DEFAULTS = { mode: 'off', host: '', port: 9100, name: '', paperWidth: 80, autoPrint: false, openDrawer: true };

// Qoraal kaliya oo ASCII ah: waxaa laga saaraa xarfaha xakamaynta si aan loo duri karin amarro ESC/POS.
export const clean = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?').slice(0, 64);

export function buildJob(lines, { drawer = false } = {}) {
  const parts = [Buffer.from([ESC, 0x40]), Buffer.from([ESC, 0x74, 0x00])]; // init + code page 0
  if (drawer) parts.push(Buffer.from([ESC, 0x70, 0x00, 0x19, 0xfa])); // fur sanduuqa (pin 2, ~50ms/500ms)
  for (const l of lines) parts.push(Buffer.from(clean(l) + '\n', 'latin1'));
  if (lines.length) parts.push(Buffer.from([ESC, 0x64, 4]), Buffer.from([GS, 0x56, 0x42, 0x00])); // feed + partial cut
  return Buffer.concat(parts);
}

function sendNetwork(buf, { host, port }) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host, port });
    let done = false;
    const fin = (err) => { if (done) return; done = true; clearTimeout(t); s.destroy(); err ? reject(err) : resolve(); };
    const t = setTimeout(() => fin(new Error('Daabacaha wuu jawaabi waayay.')), 5000);
    s.on('error', (e) => fin(new Error(`Daabacaha lama gaari karo (${host}:${port}).`, { cause: e })));
    s.on('connect', () => s.end(buf, () => setTimeout(() => fin(), 150)));
  });
}

function sendSystem(buf, { name }) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), `pos-${crypto.randomBytes(6).toString('hex')}.bin`);
    fs.writeFileSync(tmp, buf);
    const done = (err) => { fs.rm(tmp, { force: true }, () => {}); err ? reject(new Error('Daabacaha nidaamka ma shaqeynayo: ' + (err.message || err))) : resolve(); };
    if (process.platform === 'win32') execFile('cmd.exe', ['/c', 'copy', '/b', tmp, `\\\\localhost\\${name}`], { timeout: 8000 }, (e) => done(e));
    else execFile('lp', ['-d', name, '-o', 'raw', tmp], { timeout: 8000 }, (e) => done(e));
  });
}

export function sendJob(buf, cfg) {
  if (cfg.mode === 'network') return sendNetwork(buf, cfg);
  if (cfg.mode === 'system') return sendSystem(buf, cfg);
  return Promise.reject(new Error('Daabacaha toos ah lama habayn.'));
}
