import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { boardIsOpen, logFault } from '../../server/db';
import { forget } from '../../server/forget';
import { endSession, readSession } from '../../server/session';

export const prerender = false;

// POST only, and Astro refuses posts from other sites. It only ever removes the sender's own entries.
export const POST: APIRoute = async ({ cookies, redirect }) => {
  const config = readConfig();
  const visitor = await readSession(config, cookies);
  if (!config || !visitor || !boardIsOpen()) return redirect('/enlist/', 303);
  try {
    const result = await forget(visitor);
    if (result !== 'gone') return redirect(`/dossier/?forget=${result}`, 303);
  } catch (error) {
    logFault(error);
    return redirect('/dossier/?forget=broken', 303);
  }
  endSession(config, cookies);
  return redirect('/enlist/?problem=forgotten', 303);
};
