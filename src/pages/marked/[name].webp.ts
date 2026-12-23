import { join } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import type { ArtKey } from '../../data/krypt';
import { markedArt, readTrail, type Mark } from '../../server/trail';

/** The site's pictures with a mark of the trail on them. Made once, while the site is built. */
export const getStaticPaths: GetStaticPaths = () =>
  Object.entries(readTrail()?.marks ?? {}).map(([name, mark]) => ({
    params: { name: markedArt(name as ArtKey)!.replace(/^.*\/|\.webp$/g, '') },
    props: { name, mark },
  }));

export const GET: APIRoute<{ name: string; mark: Mark }> = async ({ props: { name, mark } }) => {
  const picture = await sharp(join(process.cwd(), 'src/assets/art', `${name}.webp`))
    .composite([{ input: Buffer.from(mark.png, 'base64'), left: mark.x, top: mark.y }])
    .webp({ quality: 84 })
    .toBuffer();
  return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/webp' } });
};
