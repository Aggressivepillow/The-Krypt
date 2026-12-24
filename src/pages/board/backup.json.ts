import type { APIRoute } from 'astro';
import { isArchitekt } from '../../server/board';
import { readBackup } from '../../server/backup';
import { readConfig } from '../../server/config';
import { boardIsOpen, logFault } from '../../server/db';
import { readSession } from '../../server/session';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const visitor = await readSession(readConfig(), cookies);
  // The same answer for everyone else as for an address that does not exist.
  if (!visitor || !isArchitekt(visitor) || !boardIsOpen()) return new Response(null, { status: 404 });
  try {
    const day = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(await readBackup(), null, 1), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="krypt-ledger-${day}.json"`,
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    logFault(error);
    return new Response(null, { status: 503 });
  }
};
