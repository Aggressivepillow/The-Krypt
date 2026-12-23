import { claims, hitSquad } from '../data/krypt';
import { isArchitekt, readId, readLine } from './board';
import { query } from './db';
import type { Visitor } from './discord';

/**
 * Work that the board does not see: recruits and callouts. A member can only claim. Nothing
 * counts until the Architekt confirms it, and the Architekt has no rank to gain from that.
 */

export type Kind = keyof typeof claims.kinds;
export type Problem = keyof typeof claims.problems;

export interface Claim {
  id: number;
  kind: Kind;
  status: keyof typeof claims.statuses;
  subject: string;
  member_name: string;
  created_at: Date;
}

export const MAX_WAITING = 5;
export const MAX_LENGTH = 100;
const FIELDS = 'id, kind, status, subject, member_name, created_at';

/** What this member's roles let them claim. */
export function claimKinds(visitor: Visitor): Kind[] {
  if (isArchitekt(visitor)) return [];
  return [
    ...(visitor.roles.includes('ambassador') ? ['recruit' as const] : []),
    ...(visitor.roles.includes(hitSquad.id) ? ['callout' as const] : []),
  ];
}

export const readMine = (visitor: Visitor) =>
  query<Claim>(`SELECT ${FIELDS} FROM claims WHERE member_id = $1 ORDER BY id DESC LIMIT 50`, [visitor.id]);

export async function readAll(): Promise<{ waiting: Claim[]; judged: Claim[] }> {
  const [waiting, judged] = await Promise.all([
    query<Claim>(`SELECT ${FIELDS} FROM claims WHERE status = 'waiting' ORDER BY id LIMIT 100`, []),
    query<Claim>(`SELECT ${FIELDS} FROM claims WHERE status <> 'waiting' ORDER BY updated_at DESC LIMIT 100`, []),
  ]);
  return { waiting, judged };
}

export async function countWaiting(): Promise<number> {
  const [row] = await query<{ waiting: number }>("SELECT count(*)::int AS waiting FROM claims WHERE status = 'waiting'", []);
  return row!.waiting;
}

/** Handles both forms on the page. Returns what went wrong, or null. */
export async function act(visitor: Visitor, form: FormData): Promise<Problem | null> {
  const action = readLine(form, 'do');
  const kind = claimKinds(visitor).find((k) => k === action);
  if (kind) return add(visitor, kind, readLine(form, 'subject').replace(/^@+\s*/, ''));
  const id = readId(readLine(form, 'id'));
  return id && isArchitekt(visitor) ? judge(id, action) : 'late';
}

async function add(visitor: Visitor, kind: Kind, subject: string): Promise<Problem | null> {
  if (!subject) return 'missing';
  if (subject.length > MAX_LENGTH) return 'long';
  const rows = await query(
    `WITH load AS MATERIALIZED (SELECT * FROM claims_waiting($3))
     INSERT INTO claims (kind, subject, member_id, member_name)
     SELECT $1, $2, $3, $4 FROM load WHERE waiting < $5 RETURNING id`,
    [kind, subject, visitor.id, visitor.name, MAX_WAITING],
  );
  return rows.length ? null : 'many';
}

async function judge(id: number, action: string): Promise<Problem | null> {
  if (action === 'strike') return (await query('DELETE FROM claims WHERE id = $1 RETURNING id', [id])).length ? null : 'late';
  if (action !== 'confirm' && action !== 'refuse') return 'late';
  try {
    const rows = await query(
      "UPDATE claims SET status = $2, updated_at = now() WHERE id = $1 AND status = 'waiting' RETURNING id",
      [id, action === 'confirm' ? 'confirmed' : 'refused'],
    );
    return rows.length ? null : 'late';
  } catch (error) {
    // The database itself refuses to count a recruit twice.
    if (error instanceof Error && 'code' in error && error.code === '23505') return 'twice';
    throw error;
  }
}
