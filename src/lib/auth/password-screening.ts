import 'server-only';
import { createHash } from 'node:crypto';

export async function isCompromisedPassword(password: string) {
  const digest = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error();
    const entries = (await response.text()).trim().split(/\r?\n/);
    if (!entries.length || !entries.every(entry => /^[A-F0-9]{35}:\d+$/.test(entry))) throw new Error();
    return entries.some(entry => entry.slice(0, 35) === digest.slice(5) && Number(entry.slice(36)) > 0);
  } catch {
    throw new Error('Password screening is temporarily unavailable. Please try again shortly.');
  }
}
