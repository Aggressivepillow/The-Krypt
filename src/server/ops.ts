import { query } from './db';

/** Operation sign-ups, the "on tonight" list and crew splits. Who may do what is checked by the caller. */

/** A crew is at most what Discord lets one list choose. */
export const MAX_SEATS = 25;
export const MAX_AHEAD_DAYS = 90;
export const READY_HOURS = 4;

export interface Person { id: string; name: string }
export interface Op { id: number; title: string; starts: Date; closed: boolean; seats: (Person & { seat: string })[] }

export async function createOp(title: string, starts: Date): Promise<number> {
  await query(`DELETE FROM ops WHERE starts_at < now() - interval '30 days'`, []);
  const [row] = await query<{ id: number }>('INSERT INTO ops (title, starts_at) VALUES ($1, $2) RETURNING id', [title, starts]);
  return row!.id;
}

export async function readOp(id: number): Promise<Op | null> {
  const [op] = await query<Omit<Op, 'seats'>>('SELECT id, title, starts_at AS starts, closed FROM ops WHERE id = $1', [id]);
  if (!op) return null;
  const seats = await query<Op['seats'][number]>(
    'SELECT member_id AS id, member_name AS name, seat FROM op_seats WHERE op_id = $1 ORDER BY joined_at, member_id',
    [id],
  );
  return { ...op, seats };
}

/** Takes a seat or moves to another. False when the operation is closed, gone or full. */
export async function takeSeat(id: number, who: Person, seat: string): Promise<boolean> {
  // The lock on the operation makes people who press at the same moment count each other.
  const rows = await query(
    `WITH op AS MATERIALIZED (SELECT id FROM ops WHERE id = $1 AND NOT closed FOR UPDATE)
     INSERT INTO op_seats (op_id, member_id, member_name, seat)
     SELECT id, $2, $3, $4 FROM op
     WHERE EXISTS (SELECT 1 FROM op_seats WHERE op_id = $1 AND member_id = $2)
       OR (SELECT count(*) FROM op_seats WHERE op_id = $1) < $5
     ON CONFLICT (op_id, member_id) DO UPDATE SET seat = excluded.seat, member_name = excluded.member_name
     RETURNING op_id`,
    [id, who.id, who.name, seat, MAX_SEATS],
  );
  return rows.length > 0;
}

export const leaveSeat = async (id: number, member: string): Promise<void> => {
  await query('DELETE FROM op_seats s USING ops o WHERE s.op_id = o.id AND o.id = $1 AND NOT o.closed AND s.member_id = $2', [id, member]);
};

export const closeOp = async (id: number): Promise<void> => {
  await query('UPDATE ops SET closed = true WHERE id = $1', [id]);
};

export async function setReady(who: Person, parts: string): Promise<void> {
  await query('DELETE FROM ready WHERE until < now()', []);
  await query(
    `INSERT INTO ready (member_id, member_name, parts, until) VALUES ($1, $2, $3, now() + make_interval(hours => $4))
     ON CONFLICT (member_id) DO UPDATE SET member_name = excluded.member_name, parts = excluded.parts, until = excluded.until`,
    [who.id, who.name, parts, READY_HOURS],
  );
}

export const clearReady = async (member: string): Promise<void> => {
  await query('DELETE FROM ready WHERE member_id = $1', [member]);
};

export const readReady = () =>
  query<Person & { parts: string; until: Date }>(
    'SELECT member_id AS id, member_name AS name, parts, until FROM ready WHERE until > now() ORDER BY until DESC, member_id LIMIT 30',
    [],
  );

export interface Split { id: number; total: number; percent: number; crew: Person[] }

const SPLIT = 'id, total::float8 AS total, percent, crew';

export async function createSplit(total: number, percent: number, crew: Person[]): Promise<Split> {
  await query(`DELETE FROM splits WHERE created_at < now() - interval '1 day'`, []);
  const [row] = await query<Split>(
    `INSERT INTO splits (total, percent, crew) VALUES ($1, $2, $3) RETURNING ${SPLIT}`,
    [total, percent, JSON.stringify(crew)],
  );
  return row!;
}

export async function setCrew(id: number, crew: Person[]): Promise<Split | null> {
  const [row] = await query<Split>(
    `UPDATE splits SET crew = $2 WHERE id = $1 AND NOT recorded RETURNING ${SPLIT}`,
    [id, JSON.stringify(crew)],
  );
  return row ?? null;
}

export const shareOf = ({ total, percent, crew }: Split) =>
  crew.length ? Math.floor((total - Math.round((total * percent) / 100)) / crew.length) : 0;

export async function readSplit(id: number): Promise<Split | null> {
  const [row] = await query<Split>(`SELECT ${SPLIT} FROM splits WHERE id = $1 AND NOT recorded`, [id]);
  return row ?? null;
}

/**
 * Writes the total as received and each share as owed, in one statement. It happens once, and only
 * for the crew and share that were shown: a list changed meanwhile has to be looked at again.
 */
export async function recordSplit(split: Split, by: Person, note: string): Promise<boolean> {
  const rows = await query(
    `WITH done AS (
       UPDATE splits SET recorded = true WHERE id = $1 AND NOT recorded AND crew = $2::jsonb RETURNING total, crew
     ), received AS (
       INSERT INTO money (kind, member_id, member_name, amount, note) SELECT 'in', $3, $4, total, $5 FROM done
     )
     INSERT INTO money (kind, member_id, member_name, amount, note)
     SELECT 'owe', one->>'id', one->>'name', $6, $5 FROM done, jsonb_array_elements(done.crew) AS one
     RETURNING id`,
    [split.id, JSON.stringify(split.crew), by.id, by.name, note, shareOf(split)],
  );
  return rows.length > 0;
}
