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
