import { getSecret } from 'astro:env/server';

/** Cargo prices from the public UEX API, which asks for no token to read them. */

export interface Commodity { id: number; name: string; price_buy: number; price_sell: number; is_illegal: number }

const HOUR = 60 * 60 * 1000;
let kept: { at: number; list: Commodity[] } | undefined;
let asking: Promise<Commodity[]> | undefined;

async function ask(): Promise<Commodity[]> {
  // Only the tests change the address, to use a stand-in.
  const url = new URL('/2.0/commodities', getSecret('UEX_URL') || 'https://api.uexcorp.uk');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`UEX answered ${response.status}`);
  const { data } = (await response.json()) as { data?: unknown };
  if (!Array.isArray(data)) throw new Error('UEX sent no list');
  const list = data.filter((c): c is Commodity => typeof c?.id === 'number' && typeof c?.name === 'string');
  kept = { at: Date.now(), list };
  return list;
}

/** The list, asked for at most once an hour. An older one is better than none. */
export async function commodities(): Promise<Commodity[]> {
  if (kept && Date.now() - kept.at < HOUR) return kept.list;
  asking ??= ask().finally(() => { asking = undefined; });
  try {
    return await asking;
  } catch (error) {
    if (kept) return kept.list;
    throw error;
  }
}
