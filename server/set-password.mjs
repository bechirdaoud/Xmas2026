import { randomBytes } from 'node:crypto';
import { chmod, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { stdin, stderr } from 'node:process';
import { Writable } from 'node:stream';
import { createVerifier } from './access.mjs';

const destination = new URL('../.env.access', import.meta.url);
const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
const terminal = createInterface({ input: stdin, output: silent, terminal: stdin.isTTY });
try {
  stderr.write('Website password (input hidden): ');
  const password = await terminal.question('');
  stderr.write('\n');
  if (password.length < 8 || password.length > 128) throw new Error('Enter a password with 8 to 128 characters.');
  const config = [
    'SITE_PASSWORD_VERIFIER=' + await createVerifier(password),
    'SITE_SESSION_KEY=' + randomBytes(32).toString('hex'),
    '',
  ].join('\n');
  await writeFile(destination, config, { encoding: 'utf8', mode: 0o600 });
  await chmod(destination, 0o600);
  stderr.write('Password access is configured in .env.access.\n');
} catch (error) {
  stderr.write(error.message + '\n');
  process.exitCode = 1;
} finally {
  terminal.close();
}
