import type { LedgerRecord } from '../shared/domain';
import { validateRecord } from '../shared/validation';

const format = 'card-credit/v1';
const maxBytes = 8 * 1024 * 1024;
const encode = (record: LedgerRecord) => new TextEncoder().encode(JSON.stringify(record));

async function checksum(record: LedgerRecord) {
  const hash = await crypto.subtle.digest('SHA-256', encode(record));
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
}

export async function exportBackup(record: LedgerRecord) {
  const data = validateRecord(record);
  const file = { format, ...data, sha256: await checksum(data) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'card-credit-r' + data.revision + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function readBackup(file: File) {
  // Allow whitespace in older pretty-printed exports, then enforce the API limit.
  if (file.size > maxBytes * 2) throw new Error('Too large');
  const raw = JSON.parse(await file.text());
  const legacy = !Object.hasOwn(raw, 'format');
  if (!legacy && (raw.format !== format || Object.keys(raw).length !== 4)) throw new Error('Unsupported backup');
  const record = validateRecord(legacy ? raw : { revision: raw.revision, ledger: raw.ledger });
  if (encode(record).length > maxBytes) throw new Error('Too large');
  if (!legacy && raw.sha256 !== await checksum(record)) throw new Error('Invalid checksum');
  return { record, legacy };
}
