import { architekt, board, goal, koffers } from '../data/krypt';
import { query } from './db';
import type { Visitor } from './discord';
import { readSpot } from './spot';
import { cleanText } from './text';

/**
 * The request board. Two rules hold everywhere in this file:
 * - A member is shown only what their part in a job needs (see `show`).
 * - Every change checks the status and the member inside one UPDATE, so that two people
 *   who act at the same moment cannot both succeed.
 */

export type Status = keyof typeof board.statuses;
type Part = 'seeker' | 'broker' | 'harvester' | 'runner';

interface Row {
  id: number;
  status: Status;
  koffer: string;
  title: string;
  details: string;
  destination: string;
  pickup: string;
  destination_spot: string;
  pickup_spot: string;
  price: number | null;
  harvester_pay: number | null;
  runner_pay: number | null;
  seeker_id: string;
  seeker_name: string;
  broker_id: string | null;
  broker_name: string | null;
  harvester_id: string | null;
  harvester_name: string | null;
  runner_id: string | null;
  runner_name: string | null;
  dropped_by: string;
  pickup_by_harvester: boolean;
  created_at: Date;
}

/** One request as one member may see it. A field that is missing is not theirs to know. */
export interface Shown {
  id: number;
  status: Status;
  koffer: (typeof koffers)[number];
  posted: Date;
  mine: boolean;
  title?: string;
  details?: string;
  destination?: string;
  pickup?: string;
  destinationSpot?: string;
  pickupSpot?: string;
  /** The seeker gave an exact spot, but this member learns it only by taking the job. */
  spotSealed: boolean;
  price?: number;
  harvesterPay?: number;
  runnerPay?: number;
  /** Runners who took the koffer, learned both places and put it down again. */
  droppedBy?: string;
  names: { part: Part; name: string }[];
  actions: Action[];
}

export type Action = keyof typeof board.actions;
export type Problem = keyof typeof board.problems;

export const MAX_OPEN = 5;
export const MAX_A_DAY = 20;
export const MAX_PRICE = 1_000_000_000;
export const limits = { title: 80, details: 1000, destination: 200, pickup: 200 };
/** Days before a job that nobody has touched moves on by itself. The wording in krypt.ts names both. */
export const CLOSE_AFTER_DAYS = 3;
export const REOPEN_AFTER_DAYS = 7;

const LIVE = "('posted', 'priced', 'agreed', 'hunting', 'found', 'carrying', 'delivered')";

export const isArchitekt = (visitor: Visitor) => visitor.roles.includes(architekt.id);
/** The Architekt can do every job. */
export const holds = (visitor: Visitor, role: Part) => role === 'seeker' || isArchitekt(visitor) || visitor.roles.includes(role);

function show(row: Row, visitor: Visitor): Shown | null {
  const all = isArchitekt(visitor);
  const seeker = row.seeker_id === visitor.id;
  const broker = row.broker_id === visitor.id;
  const harvester = row.harvester_id === visitor.id;
  const runner = row.runner_id === visitor.id;
  // Work that is waiting for someone with this role. Nobody works on their own request.
  const mayPrice = !seeker && row.status === 'posted' && holds(visitor, 'broker');
  const mayHunt = !seeker && row.status === 'agreed' && holds(visitor, 'harvester');
  const mayCarry = !seeker && row.status === 'found' && holds(visitor, 'runner');
  if (!(all || seeker || broker || harvester || runner || mayPrice || mayHunt || mayCarry)) return null;

  const dealer = all || broker || mayPrice;
  // A job with no runner on its record has its pickup from a harvester, also in rows older than the column.
  const ownPickup = harvester && (row.pickup_by_harvester || !row.dropped_by);
  const insider = all || seeker || broker || runner;
  const names: Shown['names'] = [];
  const add = (part: Part, name: string | null, allowed: boolean) => { if (name && allowed) names.push({ part, name }); };
  add('seeker', row.seeker_name, dealer || seeker);
  add('broker', row.broker_name, true);
  add('harvester', row.harvester_name, dealer || harvester);
  add('runner', row.runner_name, dealer || runner);

  const actions: Action[] = [];
  const offer = (action: Action, allowed: boolean) => { if (allowed) actions.push(action); };
  offer('price', mayPrice || (broker && row.status === 'priced'));
  offer('accept', seeker && row.status === 'priced');
  offer('hunt', mayHunt);
  offer('found', harvester && row.status === 'hunting');
  offer('carry', mayCarry);
  offer('deliver', runner && row.status === 'carrying');
  offer('close', (seeker || broker) && row.status === 'delivered');
  offer('drop-hunt', harvester && row.status === 'hunting');
  offer('drop-koffer', runner && row.status === 'carrying');
  // Until a harvester starts, a broker can hand the job back.
  offer('drop-price', broker && ['priced', 'agreed'].includes(row.status));
  offer('withdraw', seeker && ['posted', 'priced', 'agreed'].includes(row.status));
  offer('call-off', (all || broker) && !['closed', 'withdrawn', 'called-off'].includes(row.status));
  offer('strike', all);

  // An empty text is one that was erased when the job ended.
  const text = (value: string, allowed: boolean) => (allowed && value ? value : undefined);
  const pay = (value: number | null, allowed: boolean) => (allowed && value !== null ? value : undefined);
  return {
    id: row.id,
    status: row.status,
    koffer: koffers.find((k) => k.id === row.koffer) ?? koffers[0]!,
    posted: row.created_at,
    mine: seeker || broker || harvester || runner,
    title: text(row.title, dealer || seeker || harvester || mayHunt),
    details: text(row.details, dealer || seeker || harvester || mayHunt),
    destination: text(row.destination, dealer || seeker || runner || mayCarry),
    // Only the runner who took the koffer learns where it lies. The harvester knows where they
    // left it themselves, but not where a runner put it down later.
    pickup: text(row.pickup, dealer || runner || ownPickup),
    pickupSpot: text(row.pickup_spot, dealer || runner || ownPickup),
    droppedBy: text(row.dropped_by, all || broker),
    // Looking for work is not enough to learn an exact spot. It takes being on the job.
    destinationSpot: text(row.destination_spot, insider),
    spotSealed: Boolean(row.destination_spot) && !insider && (mayPrice || mayCarry),
    price: pay(row.price, dealer || seeker),
    harvesterPay: pay(row.harvester_pay, dealer || harvester || mayHunt),
    runnerPay: pay(row.runner_pay, dealer || runner || mayCarry),
    names,
    actions,
  };
}

const showAll = (rows: Row[], visitor: Visitor) => rows.flatMap((row) => show(row, visitor) ?? []);

/**
 * Moves stuck jobs on. It runs before the board or a rank is read or changed, so there is nothing
 * to schedule: until somebody looks, nobody can tell whether it has happened.
 * - A delivered koffer that nobody marks as received is closed, so that the work counts.
 * - A hunt that goes quiet is offered again.
 * - A koffer that stays in one runner's hands counts as lost, and has to be found again.
 */
export async function tidy(): Promise<void> {
  await query(
    `UPDATE requests SET status = 'closed', ${ERASE}, updated_at = now()
     WHERE status = 'delivered' AND updated_at < now() - make_interval(days => $1)`,
    [CLOSE_AFTER_DAYS],
  );
  await query(
    `UPDATE requests SET status = 'agreed', harvester_id = NULL, harvester_name = NULL,
       runner_id = NULL, runner_name = NULL, pickup = '', pickup_spot = '',
       dropped_by = CASE WHEN runner_name IS NULL THEN dropped_by WHEN dropped_by = '' THEN runner_name
         ELSE left(dropped_by || ', ' || runner_name, 400) END,
       updated_at = now()
     WHERE status IN ('hunting', 'carrying') AND updated_at < now() - make_interval(days => $1)`,
    [REOPEN_AFTER_DAYS],
  );
}

export async function readBoard(visitor: Visitor) {
  await tidy();
  const mine = await query<Row>(
    `SELECT * FROM requests WHERE $1 IN (seeker_id, broker_id, harvester_id, runner_id)
     ORDER BY status IN ${LIVE} DESC, updated_at DESC LIMIT 50`,
    [visitor.id],
  );
  const waiting: Status[] = [
    ...(holds(visitor, 'broker') ? ['posted' as const] : []),
    ...(holds(visitor, 'harvester') ? ['agreed' as const] : []),
    ...(holds(visitor, 'runner') ? ['found' as const] : []),
    // The rest is under way in other hands. Only the Architekt sees it.
    ...(isArchitekt(visitor) ? ['priced' as const, 'hunting' as const, 'carrying' as const, 'delivered' as const] : []),
  ];
  // Oldest first, so that nothing is left waiting forever. When there are more than fit, every seeker's
  // first request comes before anyone's second, so that a few people cannot push the others out.
  const others = waiting.length
    ? await query<Row>(
        `SELECT * FROM (
           SELECT *, row_number() OVER (PARTITION BY status ORDER BY turn, id) AS place FROM (
             SELECT *, row_number() OVER (PARTITION BY status, seeker_id ORDER BY id) AS turn FROM requests
             WHERE status = ANY($2) AND seeker_id <> $1
               AND $1 NOT IN (coalesce(broker_id, ''), coalesce(harvester_id, ''), coalesce(runner_id, ''))
           ) AS fair
         ) AS queue WHERE place <= 30 ORDER BY id`,
        [visitor.id, waiting],
      )
    : [];
  return { mine: showAll(mine, visitor), others: showAll(others, visitor) };
}

export const readId = (text: string | undefined) => (/^[1-9]\d{0,8}$/.test(text ?? '') ? Number(text) : null);

/** Who is on a request and where it stands. For notices only: nothing here is shown as it is. */
export async function readRow(id: number) {
  const [row] = await query<Pick<Row, 'status' | 'seeker_id' | 'broker_id' | 'harvester_id' | 'runner_id'>>(
    'SELECT status, seeker_id, broker_id, harvester_id, runner_id FROM requests WHERE id = $1',
    [id],
  );
  return row;
}

/** Null both when there is no such request and when it is not this member's to see. */
export async function readRequest(visitor: Visitor, idText: string | undefined): Promise<Shown | null> {
  const id = readId(idText);
  if (!id) return null;
  await tidy();
  const [row] = await query<Row>('SELECT * FROM requests WHERE id = $1', [id]);
  return row ? show(row, visitor) : null;
}

/** What was typed in one field, cleaned. */
export function readText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? cleanText(value) : '';
}
export const readLine = (form: FormData, name: string) => readText(form, name).replace(/\s+/g, ' ');

/** Whole aUEC, written with or without separators. */
export function readAmount(form: FormData, name: string): number | null {
  const text = readText(form, name);
  // A separator counts only between thousands, so that "1.5" is refused and not read as 15.
  const grouped = /^\d{1,3}(?:([\s,.'])\d{3})(?:\1\d{3})*$/.test(text);
  const digits = grouped ? text.replace(/\D/g, '') : text;
  const amount = /^\d{1,10}$/.test(digits) ? Number(digits) : NaN;
  return amount <= MAX_PRICE ? amount : null;
}

export async function post(visitor: Visitor, form: FormData): Promise<{ id: number } | { problem: Problem }> {
  const koffer = readLine(form, 'koffer');
  const title = readLine(form, 'title');
  const details = readText(form, 'details');
  const destination = readLine(form, 'destination');
  if (!koffers.some((k) => k.id === koffer) || !title) return { problem: 'missing' };
  if (title.length > limits.title || details.length > limits.details || destination.length > limits.destination) {
    return { problem: 'long' };
  }
  const spot = readSpot((name) => readLine(form, name));
  if (spot === null) return { problem: 'spot' };
  // The koffer must have somewhere to go: a place from the lists, or the seeker's own words.
  if (!spot && !destination) return { problem: 'missing' };
  // A job that should have closed does not count as open.
  await tidy();
  // Withdrawn requests count for the day, so that nobody can fill the table by posting and withdrawing.
  const [row] = await query<{ id: number | null; room: boolean }>(
    `WITH load AS MATERIALIZED (SELECT * FROM seeker_load($5)),
     made AS (
       INSERT INTO requests (koffer, title, details, destination, seeker_id, seeker_name, destination_spot)
       SELECT $1, $2, $3, $4, $5, $6, $8 FROM load WHERE live < $7 AND today < $9
       RETURNING id
     )
     SELECT (SELECT id FROM made) AS id, live < $7 AS room FROM load`,
    [koffer, title, details, destination, visitor.id, visitor.name, MAX_OPEN, spot, MAX_A_DAY],
  );
  if (row!.id !== null) return { id: row!.id };
  return { problem: row!.room ? 'often' : 'many' };
}

const isAction = (value: string): value is Action => Object.hasOwn(board.actions, value);
const ERASE = "details = '', destination = '', pickup = '', destination_spot = '', pickup_spot = ''";

/** Makes one change to a request. Returns what went wrong, or null. */
export async function act(visitor: Visitor, idText: string | undefined, form: FormData): Promise<Problem | null> {
  const id = readId(idText);
  const action = readLine(form, 'do');
  if (!id || !isAction(action)) return 'late';

  // Nobody acts on a job that has already moved on.
  await tidy();

  const change = async (set: string, where: string, extra: unknown[] = []): Promise<Problem | null> => {
    const rows = await query(
      `UPDATE requests SET ${set}, updated_at = now() WHERE id = $1 AND ${where} RETURNING id`,
      [id, visitor.id, ...extra],
    );
    return rows.length ? null : 'late';
  };
  const { name } = visitor;

  switch (action) {
    case 'price': {
      const price = readAmount(form, 'price');
      const harvesterPay = readAmount(form, 'harvester-pay');
      const runnerPay = readAmount(form, 'runner-pay');
      if (price === null || harvesterPay === null || runnerPay === null) return 'amount';
      if (harvesterPay + runnerPay > price) return 'loss';
      if (!holds(visitor, 'broker')) return 'late';
      return change(
        "status = 'priced', broker_id = $2, broker_name = $3, price = $4, harvester_pay = $5, runner_pay = $6",
        "seeker_id <> $2 AND (status = 'posted' OR (status = 'priced' AND broker_id = $2))",
        [name, price, harvesterPay, runnerPay],
      );
    }
    case 'accept': {
      // The price comes back with the form, so that nobody agrees to one that changed meanwhile.
      const seen = readAmount(form, 'price');
      if (seen === null) return 'late';
      return change("status = 'agreed'", "seeker_id = $2 AND status = 'priced' AND price = $3", [seen]);
    }
    case 'hunt':
      if (!holds(visitor, 'harvester')) return 'late';
      return change("status = 'hunting', harvester_id = $2, harvester_name = $3", "seeker_id <> $2 AND status = 'agreed'", [name]);
    case 'carry':
      if (!holds(visitor, 'runner')) return 'late';
      return change("status = 'carrying', runner_id = $2, runner_name = $3", "seeker_id <> $2 AND status = 'found'", [name]);
    case 'found':
    case 'drop-koffer': {
      const pickup = readLine(form, 'pickup');
      if (!pickup) return 'missing';
      if (pickup.length > limits.pickup) return 'long';
      const spot = readSpot((name) => readLine(form, name));
      if (spot === null) return 'spot';
      return action === 'found'
        ? change("status = 'found', pickup = $3, pickup_spot = $4, pickup_by_harvester = true", "harvester_id = $2 AND status = 'hunting'", [pickup, spot])
        : change("status = 'found', pickup = $3, pickup_spot = $4, pickup_by_harvester = false, runner_id = NULL, runner_name = NULL, dropped_by = CASE WHEN dropped_by = '' THEN runner_name ELSE left(dropped_by || ', ' || runner_name, 400) END", "runner_id = $2 AND status = 'carrying'", [pickup, spot]);
    }
    case 'drop-price':
      return change(
        "status = 'posted', broker_id = NULL, broker_name = NULL, price = NULL, harvester_pay = NULL, runner_pay = NULL",
        "broker_id = $2 AND status IN ('priced', 'agreed')",
      );
    case 'drop-hunt':
      return change("status = 'agreed', harvester_id = NULL, harvester_name = NULL", "harvester_id = $2 AND status = 'hunting'");
    case 'deliver':
      return change("status = 'delivered'", "runner_id = $2 AND status = 'carrying'");
    case 'close':
      return change(`status = 'closed', ${ERASE}`, "$2 IN (seeker_id, broker_id) AND status = 'delivered'");
    case 'withdraw':
      return change(`status = 'withdrawn', ${ERASE}`, "seeker_id = $2 AND status IN ('posted', 'priced', 'agreed')");
    case 'call-off':
      return change(`status = 'called-off', ${ERASE}`, `(broker_id = $2 OR $3) AND status IN ${LIVE}`, [isArchitekt(visitor)]);
    case 'strike':
      if (!isArchitekt(visitor)) return 'late';
      return (await query('DELETE FROM requests WHERE id = $1 RETURNING id', [id])).length ? null : 'late';
  }
}

/**
 * Koffers that count toward the shared goal so far, or nothing once it is over. The same rule as
 * for rank: a job that one member did alone does not count.
 */
export async function goalCount(): Promise<number | undefined> {
  if (Date.now() >= Date.parse(goal.until)) return undefined;
  const [row] = await query<{ done: number }>(
    `SELECT count(*)::int AS done FROM requests
     WHERE status = 'closed' AND updated_at >= $1 AND updated_at < $2
       AND (SELECT count(DISTINCT id) FROM unnest(ARRAY[broker_id, harvester_id, runner_id]) AS worker (id)) >= 2`,
    [goal.from, goal.until],
  );
  return row!.done;
}
