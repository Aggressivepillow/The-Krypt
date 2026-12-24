import { hitSquad, ladders, roles, voidwalker, type Rank, type Role } from '../data/krypt';
import { isArchitekt, tidy } from './board';
import { boardIsOpen, logFault, query } from './db';
import type { Visitor } from './discord';

export interface Standing {
  /** Missing for a rank that stands above the ladders. */
  role?: Role;
  rank: Rank;
  /** Missing for a rank that was given by hand. */
  jobs?: number;
  next?: { name: string; left: number };
}

/** The rank on one ladder for a number of finished jobs, and what is missing for the next one. */
export function rankFor(jobs: number, list: Rank[]): Standing | null {
  const reached = list.findLast((rank) => rank.jobs! <= jobs);
  const next = list.find((rank) => rank.jobs! > jobs);
  return reached ? { rank: reached, jobs, next: next && { name: next.name, left: next.jobs! - jobs } } : null;
}

/**
 * One rank for each working role the member holds. Empty for seekers, who are clients, and for
 * the Architekt, who stands above the ladders.
 */
export async function readStandings(visitor: Visitor): Promise<Standing[] | 'unknown'> {
  if (isArchitekt(visitor)) return [];
  if (visitor.roles.includes(voidwalker.id)) return [{ rank: voidwalker }];
  const held = ladders.filter((ladder) => visitor.roles.includes(ladder.id));
  if (!held.length || !boardIsOpen()) return [];
  try {
    await tidy();
    // A job counts for each part the member did in it. A job that one member did alone does not
    // count: a rank stands for work with others. The column names are the ladder ids.
    const [row] = await query<Record<string, number>>(
      `WITH done AS (
         SELECT broker_id, harvester_id, runner_id FROM requests
         WHERE status = 'closed' AND $1 IN (broker_id, harvester_id, runner_id)
           AND (SELECT count(DISTINCT id) FROM unnest(ARRAY[broker_id, harvester_id, runner_id]) AS worker (id)) >= 2
       ), claimed AS (
         SELECT kind FROM claims WHERE status = 'confirmed' AND member_id = $1
       )
       SELECT
         (SELECT count(*) FROM done WHERE broker_id = $1)::int AS broker,
         (SELECT count(*) FROM done WHERE harvester_id = $1)::int AS harvester,
         (SELECT count(*) FROM done WHERE runner_id = $1)::int AS runner,
         (SELECT count(*) FROM claimed WHERE kind = 'recruit')::int AS ambassador,
         (SELECT count(*) FROM claimed WHERE kind = 'callout')::int AS "hit-squad"`,
      [visitor.id],
    );
    return held.flatMap((ladder) => {
      const standing = rankFor(row![ladder.id]!, ladder.ranks);
      return standing ? [{ ...standing, role: [...roles, hitSquad].find((role) => role.id === ladder.id) }] : [];
    });
  } catch (error) {
    logFault(error);
    return 'unknown';
  }
}
