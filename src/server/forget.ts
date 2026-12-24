import { dossier } from '../data/krypt';
import { tidy } from './board';
import { query } from './db';
import type { Visitor } from './discord';

/**
 * Takes a member out of the database. Finished jobs stay, because the others who worked on them
 * earn rank from them, and so does the treasury's history, but the member's ID and name are
 * swapped for a random mark and the seeker's titles are erased. Their claims, their wish for
 * shout-outs and what was noted about notices to them are deleted. Nobody who is still owed aUEC
 * can be forgotten, or there would be no one to pay. A table that gains a member's ID or name
 * has to be added here.
 */
export async function forget(visitor: Visitor): Promise<'gone' | 'busy' | 'owed'> {
  // A job that should have closed by now does not hold anyone back.
  await tidy();
  // One new mark each time. The same mark in two parts of a job keeps the count of who did it right.
  const mark = `gone:${crypto.randomUUID()}`;
  // One statement, so that nothing is half done. With a job still open, or money owed, it changes nothing.
  const [row] = await query<{ busy: boolean; owed: boolean }>(
    `WITH due AS MATERIALIZED (
       SELECT money_due($1) > 0 AS owed
     ), open AS (
       SELECT 1 FROM requests
       WHERE $1 IN (seeker_id, broker_id, harvester_id, runner_id) AND status NOT IN ('closed', 'withdrawn', 'called-off')
       LIMIT 1
     ), busy AS MATERIALIZED (
       SELECT 1 FROM open UNION ALL SELECT 1 FROM due WHERE owed
     ), jobs AS (
       UPDATE requests SET
         title = CASE WHEN seeker_id = $1 THEN $5 ELSE title END,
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
     ), gone AS (
       DELETE FROM claims WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), ledger AS (
       UPDATE money SET member_id = $3, member_name = $4 WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), wishes AS (
       DELETE FROM shoutouts WHERE member_id = $1 AND NOT EXISTS (SELECT 1 FROM busy)
     ), told AS (
       DELETE FROM notices WHERE what LIKE '% ' || $1 AND NOT EXISTS (SELECT 1 FROM busy)
     )
     SELECT EXISTS (SELECT 1 FROM open) AS busy, (SELECT owed FROM due) AS owed`,
    [visitor.id, visitor.name, mark, dossier.forget.name, dossier.forget.title],
  );
  return row!.busy ? 'busy' : row!.owed ? 'owed' : 'gone';
}
