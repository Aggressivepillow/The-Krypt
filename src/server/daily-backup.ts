import { getSecret } from 'astro:env/server';
import { readBackup } from './backup';
import { boardIsOpen, logFault } from './db';

/**
 * Posts the ledger copy to a private Discord channel, through a webhook of that channel.
 * The address of a webhook lets anyone post there, so it is a secret and is never logged.
 */
function readHook(): URL | null {
  const text = getSecret('BACKUP_WEBHOOK');
  if (!text) return null;
  const url = new URL(text);
  // Only the tests send it anywhere but Discord.
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  const discord = url.protocol === 'https:' && url.hostname === 'discord.com' && url.pathname.startsWith('/api/webhooks/');
  if (!local && !discord) throw new Error('BACKUP_WEBHOOK is not a Discord webhook address');
  return url;
}

async function send(hook: URL, content: string, file?: { name: string; text: string }): Promise<void> {
  const body = new FormData();
  body.set('payload_json', JSON.stringify({ content, allowed_mentions: { parse: [] } }));
  if (file) body.set('files[0]', new Blob([file.text], { type: 'application/json' }), file.name);
  const response = await fetch(hook, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Discord answered ${response.status} to the ledger copy`);
}

export async function backUpLedger(): Promise<'done' | 'off'> {
  const hook = readHook();
  if (!hook || !boardIsOpen()) return 'off';
  let ledger;
  try {
    ledger = await readBackup();
  } catch (error) {
    logFault(error);
    await send(hook, 'No ledger copy today: the database did not answer. Check the board.');
    throw new Error('The database did not answer');
  }
  const day = new Date().toISOString().slice(0, 10);
  await send(hook, `Ledger copy for ${day}.`, { name: `krypt-ledger-${day}.json`, text: JSON.stringify(ledger, null, 1) });
  return 'done';
}
