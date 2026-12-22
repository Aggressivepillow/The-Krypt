import type { ImageMetadata } from 'astro';
import type { ArtKey } from './krypt';

/**
 * The look of every picture: 'gray' for black and white, 'lilac' to tint them like the rest of the site.
 * The files are black and white; the tint is in krypt.css.
 */
export const look: 'gray' | 'lilac' = 'gray';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/art/*.webp', { eager: true });
export const art = (key: ArtKey): ImageMetadata => {
  const file = files[`../assets/art/${key}.webp`];
  if (!file) throw new Error(`Missing artwork: src/assets/art/${key}.webp`);
  return file.default;
};
