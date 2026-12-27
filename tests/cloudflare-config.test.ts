import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('Cloudflare routes API requests through Express before static assets', async () => {
  const configText = await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const config = JSON.parse(configText) as {
    name: string;
    main: string;
    compatibility_flags: string[];
    assets: { directory: string; binding: string; run_worker_first: string[] };
  };

  assert.equal(config.name, 'realiza');
  assert.equal(config.main, 'cloudflare/worker.ts');
  assert.ok(config.compatibility_flags.includes('nodejs_compat'));
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.binding, 'ASSETS');
  assert.ok(config.assets.run_worker_first.includes('/api'));
  assert.ok(config.assets.run_worker_first.includes('/api/*'));

  const workerSource = await readFile(new URL('../cloudflare/worker.ts', import.meta.url), 'utf8');
  assert.match(workerSource, /httpServerHandler/);
  assert.match(workerSource, /pathname\.startsWith\('\/api\/'\)/);
  assert.match(workerSource, /API temporariamente indisponível/);
});


test('Neon persistence uses the serverless HTTP driver on both platforms', async () => {
  const packageJson = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8')
  ) as { dependencies: Record<string, string> };
  assert.ok(packageJson.dependencies['@neondatabase/serverless']);
  assert.ok(packageJson.dependencies['drizzle-orm']);

  const dbSource = await readFile(new URL('../src/db/index.ts', import.meta.url), 'utf8');
  assert.match(dbSource, /from '@neondatabase\/serverless'/);
  assert.match(dbSource, /from 'drizzle-orm\/neon-http'/);
  assert.doesNotMatch(dbSource, /from ['"](?:pg|postgres|drizzle-orm\/node-postgres)['"]/);
});

test('API and store do not import Node crypto directly', async () => {
  const appSource = await readFile(new URL('../src/server/app.ts', import.meta.url), 'utf8');
  const storeSource = await readFile(new URL('../src/server/store.ts', import.meta.url), 'utf8');
  const cryptoSource = await readFile(new URL('../src/server/crypto.ts', import.meta.url), 'utf8');

  assert.match(appSource, /from '\.\/crypto\.ts'/);
  assert.match(storeSource, /from '\.\/crypto\.ts'/);
  assert.match(cryptoSource, /@noble\/hashes/);
  assert.doesNotMatch(appSource + storeSource + cryptoSource, /from ['"]node:crypto['"]/);
});


test('deployment API entry does not load dotenv or Node filesystem modules', async () => {
  const appSource = await readFile(new URL('../src/server/app.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(appSource, /dotenv|node:fs|node:path/);
});
