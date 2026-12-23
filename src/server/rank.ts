import { hitSquad, ranks, roles, type Rank } from '../data/krypt';
import { isArchitekt } from './board';
import { boardIsOpen, logFault, query } from './db';
import type { Visitor } from './discord';

export interface Standing {
  rank: Rank;
  /** Missing for a rank that was given by hand. */
  jobs?: number;
  next?: { name: string; left: number };
}

/** The rank for a number of finished jobs, and what is missing for the next one. */
export function rankFor(jobs: number, list: Rank[] = ranks): Standing | null {
  const counted = list.flatMap((rank) => (rank.jobs === undefined ? [] : [{ rank, needs: rank.jobs }]));
  const reached = counted.findLast(({ needs }) => needs <= jobs);
  const next = counted.find(({ needs }) => needs > jobs);
  return reached ? { rank: reached.rank, jobs, next: next && { name: next.rank.name, left: next.needs - jobs } } : null;
}

/** Null when the member has no rank: seekers are clients, and the Architekt stands above the ladder. */
export async function readStanding(visitor: Visitor): Promise<Standing | 'unknown' | null> {
  if (isArchitekt(visitor)) return null;
  const given = ranks.findLast((rank) => rank.jobs === undefined && visitor.roles.includes(rank.id));
  if (given) return { rank: given };
  const works = [...roles, hitSquad].some((role) => role.id !== 'seeker' && visitor.roles.includes(role.id));
  if (!works || !boardIsOpen()) return null;
  try {
    // One job counts once, also for a member who did more than one part of it. A job that one member
    // did alone does not count: a rank stands for work with others.
    const [row] = await query<{ jobs: number }>(
      `SELECT (
         (SELECT count(*) FROM requests WHERE status = 'closed' AND $1 IN (broker_id, harvester_id, runner_id)
           AND (SELECT count(DISTINCT id) FROM unnest(ARRAY[broker_id, harvester_id, runner_id]) AS worker (id)) >= 2)
         + (SELECT count(*) FROM claims WHERE status = 'confirmed' AND member_id = $1)
       )::int AS jobs`,
      [visitor.id],
    );
    return rankFor(row!.jobs);
  } catch (error) {
    logFault(error);
    return 'unknown';
  }
}
