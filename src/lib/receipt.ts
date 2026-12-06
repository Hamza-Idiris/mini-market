import type { Sale, Settings } from './types';
import { fmt, fmtDate, fmtQty, fmtTime } from './utils';

// 80mm = 40 xaraf, 58mm = 32 xaraf.
export const cols = (st: Settings) => (st.printer?.paperWidth === 58 ? 32 : 40);

function layout(W: number) {
  return {
    center: (s: string) => (s.length >= W ? s : ' '.repeat(Math.floor((W - s.length) / 2)) + s),
    lr: (l: string, r: string) => { const sp = W - l.length - r.length; return sp > 0 ? l + ' '.repeat(sp) + r : l.slice(0, Math.max(0, W - r.length - 1)) + ' ' + r; },
    wrap: (s: string, w = W) => { const out: string[] = []; for (let i = 0; i < s.length; i += w) out.push(s.slice(i, i + w)); return out.length ? out : ['']; },
    HR: '-'.repeat(W), DBL: '='.repeat(W),
  };
}

function header(st: Settings, W: number, title: string, copy: boolean) {
  const { center, wrap, HR } = layout(W);
  const L: string[] = [center(st.shopName.toUpperCase())];
  wrap(st.shopAddress, W - 4).forEach((l) => L.push(center(l)));
  if (st.shopPhone) L.push(center('Tel: ' + st.shopPhone));
  L.push(HR, center(title));
  if (copy) L.push(center('*** NUQUL ***'));
  L.push(HR);
  return L;
}

export function receiptLines(s: Sale, st: Settings, copy = false): string[] {
  const W = cols(st); const { center, lr, wrap, HR, DBL } = layout(W);
  const credit = s.method === 'credit';
  const L = header(st, W, credit ? 'RASIIDKA AMAAHDA' : 'RASIIDKA IIBKA', copy);
  L.push(lr('Lambar:', s.receiptNo));
  L.push(lr('Taariikh:', `${fmtDate(s.createdAt)} ${fmtTime(s.createdAt)}`));
  L.push(lr(credit ? 'Diiwaangeliyay:' : 'Kaashiye:', s.cashierName.slice(0, W - 17)));
  if (credit && s.customerName) L.push(lr('Macmiil:', s.customerName.slice(0, W - 9)));
  L.push(HR);
  for (const i of s.items) {
    wrap(i.name).forEach((l) => L.push(l));
    L.push(lr(`  ${fmtQty(i.qty)} ${i.unit} x ${fmt(i.unitPrice)}`, fmt(i.subtotal)));
  }
  L.push(HR);
  L.push(lr('Wadarta hoose', fmt(s.subtotal)));
  if (s.discount > 0) L.push(lr('Qiimo-dhimis', '-' + fmt(s.discount)));
  L.push(lr(credit ? 'WADARTA AMAAHDA' : 'WADARTA GUUD', fmt(s.total)), DBL);
  if (credit) {
    if (s.balanceAfter !== undefined) L.push(lr('Deynta guud hadda', fmt(s.balanceAfter)), HR);
    L.push('Saxiixa macmiilka:', '', '', '_'.repeat(Math.min(28, W - 4)), '');
  } else {
    L.push(lr('Habka lacag-bixinta', s.methodLabel));
    if (s.reference) L.push(lr('Tixraac', s.reference));
    L.push(lr('Lacagta la helay', fmt(s.received)), lr('Haraaga la celiyay', fmt(s.change)), HR);
  }
  L.push(center('Mahadsanid, macmiil!'), center('Nala soo laabo mar kale.'));
  return L;
}

export interface PaymentSlip { customerName: string; amount: number; method: string; balanceAfter: number; at: number; by: string }
export function paymentSlipLines(p: PaymentSlip, st: Settings, copy = false): string[] {
  const W = cols(st); const { center, lr, HR, DBL } = layout(W);
  const L = header(st, W, 'RASIIDKA BIXINTA DEYNTA', copy);
  L.push(lr('Taariikh:', `${fmtDate(p.at)} ${fmtTime(p.at)}`), lr('Macmiil:', p.customerName.slice(0, W - 9)), lr('La helay by:', p.by.slice(0, W - 14)), HR);
  L.push(lr('Habka', p.method), lr('LACAGTA LA BIXIYAY', fmt(p.amount)), DBL, lr('Deynta hadhay', fmt(p.balanceAfter)), HR);
  L.push(center('Mahadsanid!'));
  return L;
}

export function printReceipt(lines: string[]) {
  let el = document.getElementById('print-area');
  if (!el) { el = document.createElement('div'); el.id = 'print-area'; document.body.appendChild(el); }
  el.textContent = lines.join('\n');
  window.print();
}

// PDF yar oo toos ah (Courier, 80mm) - dependency dheeraad ah looma baahan.
export function buildPdf(lines: string[]): Blob {
  const fs = 8, lh = 10.5, m = 12, w = 226.77;
  const h = Math.max(160, Math.round(lines.length * lh + m * 2));
  const esc = (s: string) => s.replace(/[^\x20-\x7E]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 ${fs} Tf ${lh} TL ${m} ${h - m - fs} Td\n` + lines.map((l) => `(${esc(l)}) Tj T*`).join('\n') + '\nET';
  const objs = [
    '', '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
  ];
  let out = '%PDF-1.4\n';
  const offs: number[] = [];
  for (let i = 1; i <= 5; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const x = out.length;
  out += 'xref\n0 6\n0000000000 65535 f \n' + offs.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new Blob([out], { type: 'application/pdf' });
}

export function downloadPdf(lines: string[], filename: string) {
  const url = URL.createObjectURL(buildPdf(lines));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
