import type { APIRoute } from 'astro';
import { readConfig } from '../server/config';
import { readTrail } from '../server/trail';

export const prerender = false;

export const GET: APIRoute = () => {
  const robots = (readConfig() && readTrail()?.robots) || 'User-agent: *\nDisallow:\n';
  return new Response(robots, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
