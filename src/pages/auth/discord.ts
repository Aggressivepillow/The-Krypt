import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { authorizeUrl, randomToken } from '../../server/discord';
import { saveAttempt } from '../../server/session';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, redirect }) => {
  const config = readConfig();
  if (!config) return redirect('/enlist/');
  const state = randomToken();
  const verifier = randomToken();
  saveAttempt(config, cookies, state, verifier);
  return redirect(await authorizeUrl(config, state, verifier));
};
