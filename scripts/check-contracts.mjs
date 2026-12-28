import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const backend = resolve(process.env.BACKEND_DIR || '../card-credit-be');
for (const path of ['shared/domain.ts', 'shared/validation.ts', 'shared/glance.ts','shared/rewards.ts','shared/tracking.ts']) {
  if (!readFileSync(path).equals(readFileSync(resolve(backend, path)))) throw new Error('FE/BE mismatch in ' + path);
}
console.log('Ledger schema, calculations and validation match backend.');
