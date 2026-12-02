import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const cookieName = 'xmas2026_access';
const sessionSeconds = 12 * 60 * 60;
const verifierPattern = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{64})$/;
const sessionPattern = /^([0-9]{10,12})\.([0-9a-f]{32})\.([0-9a-f]{64})$/;

export async function createVerifier(password) {
  const salt = randomBytes(16);
  const digest = await derive(password, salt, 32);
  return ['scrypt-v1', salt.toString('hex'), digest.toString('hex')].join('$');
}

export function accessSettings(env) {
  const verifier = verifierPattern.exec(env.SITE_PASSWORD_VERIFIER ?? '');
  const secret = env.SITE_SESSION_KEY ?? '';
  if (!verifier || !/^[0-9a-f]{64}$/.test(secret)) {
    throw new Error('Password access is missing. Run npm run set-password, or set SITE_PASSWORD_VERIFIER and SITE_SESSION_KEY.');
  }
  return {
    salt: Buffer.from(verifier[1], 'hex'),
    digest: Buffer.from(verifier[2], 'hex'),
    key: Buffer.from(secret, 'hex'),
    secureCookie: env.SITE_SECURE_COOKIE !== '0',
  };
}

export async function passwordMatches(password, settings) {
  return timingSafeEqual(await derive(password, settings.salt, 32), settings.digest);
}

function signature(value, key) {
  return createHmac('sha256', key).update(value).digest();
}

export function hasSession(cookies, settings, now = Date.now()) {
  const value = (cookies ?? '').split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1) ?? '';
  const match = sessionPattern.exec(value);
  if (!match || Number(match[1]) <= Math.floor(now / 1000)) return false;
  return timingSafeEqual(signature(match[1] + '.' + match[2], settings.key), Buffer.from(match[3], 'hex'));
}

export function sessionCookie(settings, now = Date.now()) {
  const payload = (Math.floor(now / 1000) + sessionSeconds) + '.' + randomBytes(16).toString('hex');
  return cookie(payload + '.' + signature(payload, settings.key).toString('hex'), sessionSeconds, settings);
}

export function clearedCookie(settings) {
  return cookie('', 0, settings);
}

function cookie(value, lifetime, settings) {
  return cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + lifetime + (settings.secureCookie ? '; Secure' : '');
}
