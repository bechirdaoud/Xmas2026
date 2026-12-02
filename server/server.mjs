import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { accessSettings, clearedCookie, hasSession, passwordMatches, sessionCookie } from './access.mjs';

const contentTypes = {
  '.avif': 'image/avif', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

const securityHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const loginScript = "if(window.location.hash)document.querySelector('[name=route]').value=window.location.hash;";
const scriptHash = createHash('sha256').update(loginScript).digest('base64');
const loginHeaders = {
  'Content-Type': contentTypes['.html'],
  'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'sha256-" + scriptHash + "'",
};

function loginPage(message, route = '') {
  const retainedRoute = route.replaceAll('&', '&amp;');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Xmas2026 · Private access</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:1.25rem;background:#f8f5ee;color:#233e32;font:1rem/1.5 system-ui,sans-serif}
main{width:min(100%,31rem);background:#fffdf8;border:1px solid #dedbcf;border-top:5px solid #233e32;border-radius:.6rem;padding:clamp(1.5rem,5vw,3rem)}
h1{font:normal clamp(2.4rem,7vw,3.5rem)/1.06 Georgia,serif;letter-spacing:-.05em;margin:.4rem 0 .75rem}
p{margin:0 0 1.35rem;color:#4a5b50}.label{font-size:.8rem;font-weight:650;letter-spacing:.12em;text-transform:uppercase;margin:0}label{display:block;font-weight:650}
input,button{font:inherit;display:block;width:100%;border-radius:.27rem;min-height:3rem;margin-top:.45rem;padding:.5rem .75rem}
input{color:#233e32;background:#fffdf8;border:1px solid #8b9b91}button{color:white;background:#233e32;border:1px solid #233e32;cursor:pointer;margin-top:1rem;font-weight:650}
:focus-visible{outline:3px solid #996034;outline-offset:3px}.message{color:#843120}
</style></head><body><main><p class="label">Xmas2026</p><h1>Private trip journal</h1><p>Enter your password to open the itinerary.</p>
${message ? `<p class="message" role="alert">${message}</p>` : ''}
<form method="post" action="/login"><label for="password">Website password</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="128" required>
<input name="route" type="hidden" value="${retainedRoute}"><button>Enter website</button></form></main><script>${loginScript}</script></body></html>`;
}

function send(response, status, body = '', headers = {}) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  response.end(body);
}

function redirect(response, destination, headers) {
  send(response, 303, '', { Location: destination, ...headers });
}

const maxFormBytes = 2048;
async function readForm(request) {
  if (!request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')
      || Number(request.headers['content-length']) > maxFormBytes) return null;
  const parts = [];
  let bytes = 0;
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    bytes += part.length;
    if (bytes > maxFormBytes) {
      request.resume();
      return null;
    }
    parts.push(part);
  }
  return new URLSearchParams(Buffer.concat(parts).toString());
}

function safeRoute(value) {
  return /^#\/[A-Za-z0-9/?&=._%-]{0,450}$/.test(value ?? '') ? value : '';
}

function inside(directory, target) {
  const entry = relative(directory, target);
  return entry !== '..' && !entry.startsWith('..' + sep) && !isAbsolute(entry);
}

async function serveFile(directory, pathname, request, response) {
  const entry = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (entry.includes('\\') || entry.includes('\0') || entry.split('/').some(part => !part || part.startsWith('.'))) {
    return send(response, 404, 'Page not found.');
  }
  let path;
  let info;
  try {
    path = await realpath(resolve(directory, entry));
    if (!inside(directory, path)) return send(response, 404, 'Page not found.');
    info = await stat(path);
  } catch {
    return send(response, 404, 'Page not found.');
  }
  if (!info.isFile()) return send(response, 404, 'Page not found.');
  response.writeHead(200, {
    'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream',
    'Content-Length': info.size,
  });
  if (request.method === 'HEAD') return response.end();
  await pipeline(createReadStream(path), response);
}

const hitLimit = 8;
const attemptWindow = 5 * 60_000;
const maxAttemptRecords = 256;

export async function createProtectedServer({ directory, settings }) {
  const root = await realpath(directory);
  if (!(await stat(resolve(root, 'index.html'))).isFile()) throw new Error('Build the site before starting the protected server.');
  const attempts = new Map();

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (request, response) => {
    for (const [key, value] of Object.entries(securityHeaders)) response.setHeader(key, value);
    try {
      let path;
      try {
        path = decodeURIComponent(new URL(request.url, 'http://local.invalid').pathname);
      } catch {
        return send(response, 400, 'Invalid request.');
      }
      const method = request.method;
      if (method === 'POST' && (path === '/login' || path === '/logout')) {
        if (request.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(request.headers['sec-fetch-site'])) {
          return send(response, 403, 'Open the login form directly.');
        }
        if (path === '/logout') return redirect(response, '/', { 'Set-Cookie': clearedCookie(settings) });
        const now = Date.now();
        for (const [key, item] of attempts) if (now >= item.until) attempts.delete(key);
        const address = request.socket.remoteAddress ?? 'unknown';
        const previous = attempts.get(address);
        if (previous && previous.count >= hitLimit) {
          return send(response, 429, loginPage('Too many attempts. Try again in a few minutes.'), { ...loginHeaders, 'Retry-After': String(Math.ceil((previous.until - now) / 1000)) });
        }
        const form = await readForm(request);
        const password = form?.get('password') ?? '';
        const route = safeRoute(form?.get('route'));
        if (!form || password.length > 128 || !password) return send(response, 400, loginPage('Enter your website password.', route), loginHeaders);
        const checkedAt = Date.now();
        const item = attempts.get(address);
        if (item && checkedAt < item.until && item.count >= hitLimit) {
          return send(response, 429, loginPage('Too many attempts. Try again in a few minutes.', route), { ...loginHeaders, 'Retry-After': String(Math.ceil((item.until - checkedAt) / 1000)) });
        }
        if (!item && attempts.size >= maxAttemptRecords) attempts.delete(attempts.keys().next().value);
        attempts.set(address, item && checkedAt < item.until ? { ...item, count: item.count + 1 } : { count: 1, until: checkedAt + attemptWindow });
        if (await passwordMatches(password, settings)) {
          attempts.delete(address);
          return redirect(response, '/' + route, { 'Set-Cookie': sessionCookie(settings) });
        }
        return send(response, 401, loginPage('That password did not match.', route), loginHeaders);
      }
      if (method !== 'GET' && method !== 'HEAD') return send(response, 405, 'Method not allowed.');
      if (!hasSession(request.headers.cookie, settings)) {
        if (path === '/' || path === '/login') return send(response, 200, method === 'HEAD' ? '' : loginPage(), loginHeaders);
        return send(response, 401, 'Website password required.');
      }
      if (path === '/login') return redirect(response, '/', {});
      return await serveFile(root, path, request, response);
    } catch {
      if (!response.headersSent) send(response, 500, 'The website could not handle this request.');
      else response.destroy();
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const host = process.env.SITE_HOST ?? '127.0.0.1';
    const port = Number(process.env.PORT ?? 4173);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
    const settings = accessSettings(process.env);
    const loopback = ['127.0.0.1', '::1', 'localhost'].includes(host);
    if (loopback && process.env.SITE_SECURE_COOKIE === undefined) settings.secureCookie = false;
    if (!loopback && !settings.secureCookie) throw new Error('Use HTTPS and Secure cookies when serving outside loopback.');
    const server = await createProtectedServer({ directory: new URL('../dist/', import.meta.url), settings });
    server.on('error', error => {
      console.error(error.message);
      process.exitCode = 1;
    });
    server.listen(port, host, () => console.log('Password-protected website listening on ' + host + ':' + port));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
