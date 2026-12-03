import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const backend = resolve(process.env.BACKEND_DIR || '../card-credit-be');
if (!readFileSync('shared/domain.ts').equals(readFileSync(resolve(backend, 'shared/domain.ts')))) throw new Error('FE/BE shared HTTP schema differs');
console.log('HTTP schema mirror matches backend.');
