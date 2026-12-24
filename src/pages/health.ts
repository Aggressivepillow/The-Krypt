import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * For an uptime monitor. It answers from a running server, so it fails when the server side does,
 * while the front page is a built file and would still load. It does not touch the database:
 * frequent visits would keep the free database awake. The daily task checks that instead.
 */
export const GET: APIRoute = () => new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
