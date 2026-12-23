import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { drawSound } from '../../server/signal';
import { readProgress, readTrail } from '../../server/trail';

export const prerender = false;

/** The sound of the door that the visitor stands in front of, and of no later one. */
export const GET: APIRoute = async ({ cookies }) => {
  const config = readConfig();
  const trail = config && readTrail();
  const sound = trail?.doors[await (trail ? readProgress(config, cookies, trail) : 0)]?.sound;
  if (!sound) return new Response(null, { status: 404 });
  return new Response(drawSound(sound), { headers: { 'content-type': 'audio/wav', 'cache-control': 'private, no-store' } });
};
