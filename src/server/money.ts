import { discord } from '../data/krypt';
import { query } from './db';

/**
 * The treasury's ledger. aUEC moves by hand inside the game; this only writes down what moved.
 * 'in' is money the treasury received, 'owe' is money it owes a member, 'out' is money it paid.
 * Only the Architekt writes in it. A member sees their own lines.
 */

export interface Entry {
  id: number;
  kind: 'in' | 'owe' | 'out';
  member_id: string;
  member_name: string;
  amount: number;
  job: number | null;
  note: string;
}
export type Problem = keyof typeof discord.money.problems;
export interface Person { id: string; name: string }

/** The treasury's share of a settled job's price, in percent. */
export const TREASURY_PERCENT = 15;
export const MAX_NOTE = 100;

// Amounts are whole numbers far below what a float holds exactly.
const FIELDS = 'id, kind, member_id, member_name, amount::float8 AS amount, job, note';

export async function add(kind: 'in' | 'owe', who: Person, amount: number, job: number | null, note: string): Promise<Problem | null> {
  // A second entry that settles the same job in the same way is refused by the database.
  const rows = await query(
    `INSERT INTO money (kind, member_id, member_name, amount, job, note) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING RETURNING id`,
    [kind, who.id, who.name, amount, job, note],
  );
  return rows.length ? null : 'settled';
}

/** Records a payment, never more than is owed, so that a double press cannot pay twice. */
export async function pay(who: Person, amount: number): Promise<Problem | null> {
  const rows = await query(
    `WITH due AS MATERIALIZED (SELECT money_due($1) AS owed)
     INSERT INTO money (kind, member_id, member_name, amount, note)
     SELECT 'out', $1, $2, $3, '' FROM due WHERE $3 <= owed RETURNING id`,
    [who.id, who.name, amount],
  );
  return rows.length ? null : 'more';
}

/**
 * Turns a finished job into what the harvester, the runner and the broker are owed. The treasury
 * keeps its share. It works only once, and only after the job's price has been received.
 */
export async function settle(job: number): Promise<Problem | null> {
  const [row] = await query<{ ready: boolean; paid: boolean; done: boolean }>(
    `SELECT r.status IN ('delivered', 'closed') AND r.price IS NOT NULL AS ready,
       coalesce((SELECT sum(amount) FROM money WHERE kind = 'in' AND job = r.id), 0) >= coalesce(r.price, 0) AS paid,
       EXISTS (SELECT 1 FROM money WHERE kind = 'owe' AND job = r.id) AS done
     FROM requests r WHERE r.id = $1`,
    [job],
  );
  if (!row?.ready) return 'unfinished';
  if (row.done) return 'settled';
  if (!row.paid) return 'unpaid';
  const rows = await query(
    `INSERT INTO money (kind, member_id, member_name, amount, job, note)
     SELECT 'owe', part.id, part.name, part.amount, r.id, part.role
     FROM requests r, LATERAL (VALUES
       (r.harvester_id, r.harvester_name, r.harvester_pay, 'harvester'),
       (r.runner_id, r.runner_name, r.runner_pay, 'runner'),
       (r.broker_id, r.broker_name,
        greatest(r.price - r.harvester_pay - r.runner_pay - round(r.price * $2 / 100.0)::int, 0), 'broker')
     ) AS part (id, name, amount, role)
     WHERE r.id = $1 AND part.id IS NOT NULL AND part.amount > 0
     ON CONFLICT DO NOTHING RETURNING id`,
    [job, TREASURY_PERCENT],
  );
  return rows.length ? null : 'settled';
}

export const undo = async (id: number): Promise<Problem | null> =>
  (await query('DELETE FROM money WHERE id = $1 RETURNING id', [id])).length ? null : 'missing';

export interface Totals { balance: number; held: number; owed: number; own: number }

export async function readLedger() {
  const [totals, due, recent] = await Promise.all([
    query<Omit<Totals, 'own'>>(
      `SELECT
         coalesce(sum(amount) FILTER (WHERE kind = 'in'), 0)::float8
           - coalesce(sum(amount) FILTER (WHERE kind = 'out'), 0)::float8 AS balance,
         -- What a client paid for a job is held until the job is settled or refunded.
         coalesce(sum(amount) FILTER (WHERE kind = 'in' AND job IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM money o WHERE o.kind = 'owe' AND o.job = m.job)), 0)::float8 AS held,
         coalesce(sum(amount) FILTER (WHERE kind = 'owe'), 0)::float8
           - coalesce(sum(amount) FILTER (WHERE kind = 'out'), 0)::float8 AS owed
       FROM money m`,
      [],
    ),
    query<Person & { amount: number }>(
      `SELECT member_id AS id, max(member_name) AS name,
         sum(CASE kind WHEN 'owe' THEN amount ELSE -amount END)::float8 AS amount
       FROM money WHERE kind <> 'in' GROUP BY member_id
       HAVING sum(CASE kind WHEN 'owe' THEN amount ELSE -amount END) > 0 ORDER BY amount DESC, id`,
      [],
    ),
    query<Entry>(`SELECT ${FIELDS} FROM money ORDER BY id DESC LIMIT 10`, []),
  ]);
  const { balance, held, owed } = totals[0]!;
  return { totals: { balance, held, owed, own: balance - held - owed }, due, recent };
}

/** One member's own side: what they are owed and their last lines. */
export async function readOwed(member: string) {
  const [[sum], recent] = await Promise.all([
    query<{ owed: number }>(
      `SELECT coalesce(sum(CASE kind WHEN 'owe' THEN amount WHEN 'out' THEN -amount END), 0)::float8 AS owed
       FROM money WHERE member_id = $1`,
      [member],
    ),
    query<Entry>(`SELECT ${FIELDS} FROM money WHERE member_id = $1 ORDER BY id DESC LIMIT 10`, [member]),
  ]);
  return { owed: sum!.owed, recent };
}
