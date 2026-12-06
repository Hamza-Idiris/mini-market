// HTTPS gudaha: waxay abuuraysaa CA gaar ah + shahaado server-ka u ah (IP-yada shabakadda).
// Aaladaha dukaanka waxay rakibaan CA-ga hal mar (bogga /install-cert) -> HTTPS aamin ah -> PWA + offline buuxa.
import forge from 'node-forge';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA } from './db.js';

const DIR = path.join(DATA, 'certs');
const f = (n) => path.join(DIR, n);

export const lanIps = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
export const hostList = () => ['localhost', '127.0.0.1', ...lanIps(), ...(process.env.HTTPS_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean)];

const newKey = () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } });
  const priv = forge.pki.privateKeyFromPem(privateKey);
  return { pem: privateKey, priv, pub: forge.pki.setRsaPublicKey(priv.n, priv.e) };
};
const serial = () => '01' + crypto.randomBytes(8).toString('hex');
const isIp = (h) => /^\d+\.\d+\.\d+\.\d+$/.test(h);

export function ensureCerts() {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  // CA (10 sano) - hal mar
  if (!fs.existsSync(f('ca.pem')) || !fs.existsSync(f('ca-key.pem'))) {
    const k = newKey(); const ca = forge.pki.createCertificate();
    ca.publicKey = k.pub; ca.serialNumber = serial();
    ca.validity.notBefore = new Date(Date.now() - 86400_000); ca.validity.notAfter = new Date(Date.now() + 3650 * 86400_000);
    const attrs = [{ name: 'commonName', value: 'Suuq Baraka POS Local CA' }, { name: 'organizationName', value: 'Suuq Baraka POS' }];
    ca.setSubject(attrs); ca.setIssuer(attrs);
    ca.setExtensions([{ name: 'basicConstraints', cA: true, critical: true }, { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true }, { name: 'subjectKeyIdentifier' }]);
    ca.sign(k.priv, forge.md.sha256.create());
    fs.writeFileSync(f('ca.pem'), forge.pki.certificateToPem(ca));
    fs.writeFileSync(f('ca-key.pem'), k.pem, { mode: 0o600 });
  }
  // Shahaadada server-ka (825 maalmood); dib ayaa loo abuuraa haddii IP-yadu is beddelaan ama waqtigu dhow yahay
  const hosts = hostList(); const stamp = JSON.stringify(hosts);
  const need = !fs.existsSync(f('server.pem')) || !fs.existsSync(f('hosts.json')) || fs.readFileSync(f('hosts.json'), 'utf8') !== stamp ||
    forge.pki.certificateFromPem(fs.readFileSync(f('server.pem'), 'utf8')).validity.notAfter.getTime() < Date.now() + 30 * 86400_000;
  if (need) {
    const caCert = forge.pki.certificateFromPem(fs.readFileSync(f('ca.pem'), 'utf8'));
    const caKey = forge.pki.privateKeyFromPem(fs.readFileSync(f('ca-key.pem'), 'utf8'));
    const k = newKey(); const c = forge.pki.createCertificate();
    c.publicKey = k.pub; c.serialNumber = serial();
    c.validity.notBefore = new Date(Date.now() - 86400_000); c.validity.notAfter = new Date(Date.now() + 825 * 86400_000);
    c.setSubject([{ name: 'commonName', value: 'Suuq Baraka POS Server' }]); c.setIssuer(caCert.subject.attributes);
    c.setExtensions([
      { name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames: hosts.map((h) => (isIp(h) ? { type: 7, ip: h } : { type: 2, value: h })) },
    ]);
    c.sign(caKey, forge.md.sha256.create());
    fs.writeFileSync(f('server.pem'), forge.pki.certificateToPem(c) + forge.pki.certificateToPem(caCert));
    fs.writeFileSync(f('server-key.pem'), k.pem, { mode: 0o600 });
    fs.writeFileSync(f('hosts.json'), stamp);
  }
  return { key: fs.readFileSync(f('server-key.pem')), cert: fs.readFileSync(f('server.pem')), caFile: f('ca.pem'), hosts };
}
