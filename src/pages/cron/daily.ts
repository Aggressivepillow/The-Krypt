import type { APIRoute } from 'astro';
import { getSecret } from 'astro:env/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { botTasks } from '../../server/bot/daily';
import { backUpLedger } from '../../server/daily-backup';

export const prerender = false;

/**
 * What runs once a day. Vercel calls it (see "crons" in vercel.json) and sends CRON_SECRET.
 * The free plan allows one run a day, so put every daily job in this list.
 */
const tasks: { name: string; run: () => Promise<unknown> }[] = [
  { name: 'ledger copy', run: backUpLedger },
  ...botTasks,
];

const digest = (text: string) => createHash('sha256').update(text).digest();

export const GET: APIRoute = async ({ request }) => {
  const secret = getSecret('CRON_SECRET');
  const given = request.headers.get('authorization') ?? '';
  // Without the secret this address looks like any other that does not exist.
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) return new Response(null, { status: 404 });

  const results: Record<string, string> = {};
  // One after another, and one that fails does not stop the rest.
  for (const { name, run } of tasks) {
    try {
      // A task answers "off" when it is not set up.
      results[name] = (await run()) === 'off' ? 'off' : 'done';
    } catch (error) {
      console.error(`The daily task "${name}" failed:`, error instanceof Error ? error.name : 'unknown');
      results[name] = 'failed';
    }
  }
  return Response.json(results, { status: Object.values(results).includes('failed') ? 500 : 200 });
};
