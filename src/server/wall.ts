import { isArchitekt, readId } from './board';
import { query } from './db';
import type { Visitor } from './discord';

/** The wall of keyholders. A member is on it only if they asked to be, once for each set of doors. */
export interface Keyholder { id: number; season: string; member_id: string; member_name: string }

export const readWall = () =>
  query<Keyholder>('SELECT id, season, member_id, member_name FROM keyholders ORDER BY season DESC, finished_at, id LIMIT 500', []);

/** `finished` is when the last door opened, in seconds since 1970, from the signed cookie of the trail. */
export async function sign(visitor: Visitor, season: string, finished: number | undefined): Promise<void> {
  await query(
    `INSERT INTO keyholders (season, member_id, member_name, finished_at)
     VALUES ($1, $2, $3, coalesce(to_timestamp($4::double precision), now())) ON CONFLICT (season, member_id) DO NOTHING`,
    [season, visitor.id, visitor.name, finished ?? null],
  );
}

/** A member takes their own name off. The Architekt can take off anyone's. */
export async function strike(visitor: Visitor, entry: string): Promise<void> {
  const id = readId(entry);
  if (id) await query('DELETE FROM keyholders WHERE id = $1 AND (member_id = $2 OR $3)', [id, visitor.id, isArchitekt(visitor)]);
}

/** Whether this member finished before everyone else on the wall, in any season. */
export async function isFirst(visitor: Visitor): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM keyholders k WHERE member_id = $1 AND NOT EXISTS (
       SELECT 1 FROM keyholders e WHERE e.season = k.season AND (e.finished_at, e.id) < (k.finished_at, k.id)
     ) LIMIT 1`,
    [visitor.id],
  );
  return rows.length > 0;
}
