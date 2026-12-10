import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generate } from 'selfsigned';
import type { HostSettings } from '@wb/core';
import { lanAddresses } from './network.js';

export interface TlsFiles {
  key: string;
  cert: string;
}

interface StoredCert extends TlsFiles {
  ips: string[];
  expires: string;
}

/**
 * A certificate made on this computer, kept in `<dataDir>/host/`. Browsers warn about it once
 * (nobody vouches for it), but the connection is still encrypted. It is remade when it is
 * close to expiring or when this computer has an address it doesn't name.
 */
export async function selfSignedCertificate(dataDir: string): Promise<TlsFiles> {
  const dir = join(dataDir, 'host');
  const file = join(dir, 'self-signed.json');
  const ips = lanAddresses();
  if (existsSync(file)) {
    try {
      const stored = JSON.parse(readFileSync(file, 'utf8')) as StoredCert;
      const fresh = Date.parse(stored.expires) - Date.now() > 30 * 24 * 60 * 60 * 1000;
      if (fresh && ips.every((ip) => stored.ips.includes(ip)))
        return { key: stored.key, cert: stored.cert };
    } catch {
      // remade below
    }
  }
  const notAfterDate = new Date(Date.now() + 825 * 24 * 60 * 60 * 1000);
  const pems = await generate([{ name: 'commonName', value: 'Mundus Scriptus' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate,
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      {
        name: 'subjectAltName',
        altNames: [
          { type: 2, value: 'localhost' },
          { type: 7, ip: '127.0.0.1' },
          ...ips.map((ip) => ({ type: 7 as const, ip })),
        ],
      },
    ],
  });
  const stored: StoredCert = {
    key: pems.private,
    cert: pems.cert,
    ips,
    expires: notAfterDate.toISOString(),
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(stored), { mode: 0o600 });
  return { key: stored.key, cert: stored.cert };
}

/** The certificate the listener should use, or undefined for plain HTTP. */
export async function tlsFor(host: HostSettings, dataDir: string): Promise<TlsFiles | undefined> {
  if (host.https === 'self-signed') return selfSignedCertificate(dataDir);
  if (host.https === 'own') {
    if (!host.certFile || !host.keyFile)
      throw new Error('Choose both a certificate file and a key file');
    return { cert: readFileSync(host.certFile, 'utf8'), key: readFileSync(host.keyFile, 'utf8') };
  }
  return undefined;
}
