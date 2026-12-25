import { dossier } from '../data/krypt';
import { tidy } from './board';
import { query } from './db';
import type { Visitor } from './discord';

/**
 * Takes a member out of the database. Finished jobs stay, because the others who worked on them
 * earn rank from them, but the member's ID and name are swapped for a random mark and the
 * seeker's titles are erased. Their claims, their place on the wall and their wish for shout-outs are deleted. A table that gains a member's ID or name
 * has to be added here.
 */
export async function forget(visitor: Visitor): Promise<'gone' | 'busy'> {
  // A job that should have closed by now does not hold anyone back.
  await tidy();
  // One new mark each time. The same mark in two parts of a job keeps the count of who did it right.
  const mark = `gone:${crypto.randomUUID()}`;
  // One statement, so that nothing is half done. With a job still open it changes nothing.
  const [row] = await query<{ busy: boolean }>(
    `WITH busy AS MATERIALIZED (
       (SELECT 1 FROM requests
        WHERE $1 IN (seeker_id, broker_id, harvester_id, runner_id) AND status NOT IN ('closed', 'withdrawn', 'called-off')
        LIMIT 1)
       -- Money still on its way, to the member or back to them, needs their name.
       UNION ALL
       SELECT 1 FROM money WHERE member_id = $1
       GROUP BY member_id HAVING sum(CASE kind WHEN 'owe' THEN amount WHEN 'out' THEN -amount ELSE 0 END) > 0
       UNION ALL
       (SELECT 1 FROM money i WHERE i.member_id = $1 AND i.kind = 'in' AND i.job IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM money o WHERE o.kind = 'owe' AND o.job = i.job)
        LIMIT 1)
     ), jobs AS (
       UPDATE requests SET
         title = CASE WHEN seeker_id = $1 THEN $5 ELSE title END,
         thanks_note = CASE WHEN seeker_id = $1 THEN '' ELSE thanks_note END,
         seeker_id = CASE WHEN seeker_id = $1 THEN $3 ELSE seeker_id END,
         seeker_name = CASE WHEN seeker_id = $1 THEN $4 ELSE seeker_name END,
         broker_id = CASE WHEN broker_id = $1 THEN $3 ELSE broker_id END,
         broker_name = CASE WHEN broker_id = $1 THEN $4 ELSE broker_name END,
         harvester_id = CASE WHEN harvester_id = $1 THEN $3 ELSE harvester_id END,
         harvester_name = CASE WHEN harvester_id = $1 THEN $4 ELSE harvester_name END,
         runner_id = CASE WHEN runner_id = $1 THEN $3 ELSE runner_id END,
         runner_name = CASE WHEN runner_id = $1 THEN $4 ELSE runner_name END,
         dropped_by = array_to_string(array_remove(string_to_array(dropped_by, ', '), $2), ', ')
       WHERE NOT EXISTS (SELECT 1 FROM busy)
         AND ($1 IN (seeker_id, broker_id, harvester_id, runner_id) OR $2 = ANY (string_to_array(dropped_by, ', ')))
     ), said AS (
       DELETE FROM job_messages WHERE sender_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), gone AS (
       DELETE FROM claims WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), ledger AS (
       -- The amounts stay, so that the treasury's totals stay right. A settled job's note names a part.
       UPDATE money SET member_id = $3, member_name = $4,
         note = CASE WHEN kind = 'owe' AND job IS NOT NULL THEN note ELSE '' END
       WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), wishes AS (
       DELETE FROM shoutouts WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), told AS (
       DELETE FROM notices WHERE what LIKE '% ' || $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), seats AS (
       DELETE FROM op_seats WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), listed AS (
       DELETE FROM ready WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), crews AS (
       -- A split is only the choosing of a crew. What it wrote is in the ledger, handled above.
       DELETE FROM splits WHERE crew @> jsonb_build_array(jsonb_build_object('id', $1::text)) AND NOT EXISTS (SELECT 1 FROM busy)
     ), unlisted AS (
       DELETE FROM keyholders WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     )
     SELECT EXISTS (SELECT 1 FROM busy) AS busy`,
    [visitor.id, visitor.name, mark, dossier.forget.name, dossier.forget.title],
  );
  return row!.busy ? 'busy' : 'gone';
}
