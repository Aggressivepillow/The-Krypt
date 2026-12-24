import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { identify } from '../../server/discord';
import { startSession, takeAttempt } from '../../server/session';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, redirect, url }) => {
  const config = readConfig();
  if (!config) return redirect('/enlist/');
  const attempt = takeAttempt(config, cookies);
  if (!attempt || url.searchParams.get('state') !== attempt.state) return redirect('/enlist/?problem=expired');
  const code = url.searchParams.get('code');
  if (!code) return redirect('/enlist/?problem=refused');
  try {
    await startSession(config, cookies, await identify(config, code, attempt.verifier));
  } catch (error) {
    console.error('Sign-in failed:', error instanceof Error ? error.message : 'unknown error');
    return redirect('/enlist/?problem=discord');
  }
  return redirect(attempt.next ?? '/dossier/');
};
