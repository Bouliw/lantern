// The small static server in scripts/serve.mjs, started on a free port. Run with `npm test`.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const base = mkdtempSync(join(tmpdir(), 'lantern-serve-'));
const web = join(base, 'web');
mkdirSync(web);
mkdirSync(join(base, 'web-private'));
writeFileSync(join(web, 'index.html'), '<!doctype html><title>Lantern</title>');
writeFileSync(join(base, 'web-private', 'secret.txt'), 'secret');
writeFileSync(join(base, 'overviews.json'), '{}');
const port = 20000 + Math.floor(Math.random() * 20000);
let server: ChildProcess;

function get(path: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: Record<string, unknown>; body: string }> {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => done({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', fail);
    req.end();
  });
}

before(async () => {
  server = spawn(process.execPath, ['scripts/serve.mjs', '--dir', web, '--port', String(port), '--host', '127.0.0.1', '--overviews', join(base, 'overviews.json')], { stdio: 'pipe' });
  await new Promise<void>((ready, fail) => {
    server.stdout?.once('data', () => ready());
    server.once('exit', (code) => fail(new Error(`server exited with ${code}`)));
  });
});

after(() => {
  server.kill();
  rmSync(base, { recursive: true, force: true });
});

test('a malformed address gets a 400 and the server keeps running', async () => {
  assert.equal((await get('/%E0%A4%A')).status, 400);
  assert.equal((await get('/')).status, 200);
});

test('a folder next to the served one cannot be read', async () => {
  const res = await get('/%2e%2e/web-private/secret.txt');
  assert.notEqual(res.status, 200);
  assert.ok(!res.body.includes('secret'));
});

test('only the packaged TV app (origin null) may read the summaries from another origin', async () => {
  assert.equal((await get('/overviews.json', { Origin: 'null' })).headers['access-control-allow-origin'], 'null');
  assert.equal((await get('/overviews.json', { Origin: 'https://evil.example' })).headers['access-control-allow-origin'], undefined);
});
