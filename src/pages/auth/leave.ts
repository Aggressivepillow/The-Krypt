import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { endSession } from '../../server/session';

export const prerender = false;

// POST only, and Astro refuses posts from other sites, so a link cannot sign anyone out.
export const POST: APIRoute = ({ cookies, redirect }) => {
  const config = readConfig();
  if (config) endSession(config, cookies);
  return redirect('/enlist/', 303);
};
