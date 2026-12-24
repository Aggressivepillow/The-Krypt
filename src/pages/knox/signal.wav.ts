import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { drawSound } from '../../server/signal';
import { doorsOf, readProgress, readTrail } from '../../server/trail';

export const prerender = false;

/** The sound of the door that the visitor stands in front of, and of no later one. */
export const GET: APIRoute = async ({ cookies }) => {
  const config = readConfig();
  const trail = config && readTrail();
  if (!trail) return new Response(null, { status: 404 });
  const at = await readProgress(config, cookies, trail);
  const sound = doorsOf(trail, at)[at.route ? at.side : at.main]?.sound;
  if (!sound) return new Response(null, { status: 404 });
  return new Response(drawSound(sound), { headers: { 'content-type': 'audio/wav', 'cache-control': 'private, no-store' } });
};
