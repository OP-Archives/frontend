// Copies the website build (apps/web/prod) to ./prod at the repo root,
// where the hosting deploy expects its output directory.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(root, 'apps/web/prod');
const to = resolve(root, 'prod');

if (!existsSync(from)) {
  console.error(`Website build not found at ${from}`);
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('Copied apps/web/prod -> prod');
