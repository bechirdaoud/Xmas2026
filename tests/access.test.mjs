import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { accessSettings, createVerifier, hasSession, sessionCookie } from '../server/access.mjs';
import { createProtectedServer } from '../server/server.mjs';

const testPassword = 'example-' + randomBytes(12).toString('hex');
let root, server, origin, settings;

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'xmas-access-test-'));
  const dist = join(root, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'index.html'), 'Private itinerary');
  await writeFile(join(dist, 'assets', 'main.js'), 'Private itinerary data');
  await writeFile(join(root, 'outside.txt'), 'Outside the build');
  await symlink(join(root, 'outside.txt'), join(dist, 'linked.txt'));
  settings = accessSettings({
    SITE_PASSWORD_VERIFIER: await createVerifier(testPassword),
    SITE_SESSION_KEY: randomBytes(32).toString('hex'),
    SITE_SECURE_COOKIE: '0',
  });
  server = await createProtectedServer({ directory: dist, settings });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (root) await rm(root, { recursive: true, force: true });
});

function login(password, route = '') {
  return fetch(origin + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password, route }) });
}

test('signed-out visitors receive only the login screen and no build assets', async () => {
  const page = await fetch(origin + '/');
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /Enter your password/);
  assert.doesNotMatch(html, /Private itinerary/);
  assert.match(page.headers.get('cache-control'), /no-store/);
  assert.equal((await fetch(origin + '/assets/main.js')).status, 401);
  assert.equal((await fetch(origin + '/assets/main.js', { method: 'HEAD' })).status, 401);
  assert.equal((await login('incorrect')).status, 401);
});

test('correct access preserves the deep link, gates assets and clears the browser session', async () => {
  const response = await login(testPassword, '#/day/2030-02-06?sample=1');
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/#/day/2030-02-06?sample=1');
  const fullCookie = response.headers.get('set-cookie');
  assert.match(fullCookie, /HttpOnly; SameSite=Strict/);
  const headers = { Cookie: fullCookie.split(';')[0] };
  assert.equal(await (await fetch(origin + '/assets/main.js', { headers })).text(), 'Private itinerary data');
  assert.equal((await fetch(origin + '/linked.txt', { headers })).status, 404);
  assert.equal((await fetch(origin + '/.env.access', { headers })).status, 404);
  assert.equal((await login(testPassword, '//anywhere.invalid')).headers.get('location'), '/');
  const signedOut = await fetch(origin + '/logout', { method: 'POST', headers, redirect: 'manual' });
  assert.match(signedOut.headers.get('set-cookie'), /Max-Age=0/);
});

test('the server rejects malformed, expired and rotated sessions', () => {
  const now = Date.now();
  const cookie = sessionCookie(settings, now).split(';')[0];
  assert.ok(hasSession(cookie, settings, now));
  assert.equal(hasSession(cookie + '0', settings, now), false);
  assert.equal(hasSession(cookie, settings, now + 12 * 60 * 60_000), false);
  assert.equal(hasSession(cookie, { ...settings, key: randomBytes(32) }, now), false);
  assert.throws(() => accessSettings({}), /Password access is missing/);
});

test('failed password attempts are limited even when requests arrive in parallel', async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, (_, i) => login('wrong-' + i)));
  const statuses = responses.map(response => response.status);
  assert.deepEqual(statuses.sort(), [...Array(8).fill(401), 429, 429]);
  await Promise.all(responses.map(response => response.text()));
});
