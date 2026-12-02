import { cp } from 'node:fs/promises';

await cp(new URL('./site/', import.meta.url), new URL('./dist/', import.meta.url), { recursive: true });
