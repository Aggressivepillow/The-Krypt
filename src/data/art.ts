import type { ImageMetadata } from 'astro';
import type { ArtKey } from './krypt';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/art/*.webp', { eager: true });
export const art = (key: ArtKey): ImageMetadata => {
  const file = files[`../assets/art/${key}.webp`];
  if (!file) throw new Error(`Missing artwork: src/assets/art/${key}.webp`);
  return file.default;
};
