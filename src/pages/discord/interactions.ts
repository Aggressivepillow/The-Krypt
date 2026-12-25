import type { APIRoute } from 'astro';
import { signedByDiscord } from '../../server/bot/api';
import { handle, type Interaction } from '../../server/bot/handle';
import { readBotConfig } from '../../server/config';

/** Where Discord sends each click and command. Only requests signed by Discord are answered. */
export const prerender = false;

const MAX_BODY = 100_000;

export const POST: APIRoute = async ({ request }) => {
  const config = readBotConfig();
  if (!config) return new Response(null, { status: 404 });
  if (Number(request.headers.get('content-length')) > MAX_BODY) return new Response(null, { status: 413 });
  const body = await request.text();
  if (body.length > MAX_BODY || !signedByDiscord(config, request.headers, body)) return new Response(null, { status: 401 });

  let interaction: Interaction;
  try {
    interaction = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  // The token goes into an address, so it is checked like any other input.
  if (interaction.type !== 1 && (interaction.application_id !== config.clientId || !/^[\w.-]+$/.test(interaction.token ?? ''))) {
    return new Response(null, { status: 401 });
  }
  return Response.json(await handle(config, interaction));
};
