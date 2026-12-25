import type { APIRoute } from 'astro';
import { readConfig } from '../../server/config';
import { readSalvage, typeOf } from '../../server/salvage';

export const prerender = false;

export const GET: APIRoute = ({ params }) => {
  const files = (readConfig() && readSalvage()?.files) ?? {};
  const name = params.file!;
  if (!Object.hasOwn(files, name)) return new Response(null, { status: 404 });
  const { body, header } = files[name]!;
  return new Response(body, {
    headers: {
      'content-type': typeOf(name),
      // A drawing opened by itself is a document: it may style itself and nothing more.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff',
      ...(header && { [header.name]: header.value }),
    },
  });
};
