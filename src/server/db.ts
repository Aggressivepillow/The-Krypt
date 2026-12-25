import { attachDatabasePool } from '@vercel/functions';
import { getSecret } from 'astro:env/server';
import pg from 'pg';

/** The database of the request board, the claims that count toward a rank and the wall of keyholders. */

// Safe to run again: it changes nothing once the table is there. The lock stops two servers
// that start at the same moment from both creating it.
const SCHEMA = `
  SELECT pg_advisory_xact_lock(5337);
  CREATE TABLE IF NOT EXISTS requests (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    status text NOT NULL DEFAULT 'posted' CHECK (status IN
      ('posted', 'priced', 'agreed', 'hunting', 'found', 'carrying', 'delivered', 'closed', 'withdrawn', 'called-off')),
    koffer text NOT NULL,
    title text NOT NULL,
    details text NOT NULL,
    destination text NOT NULL,
    pickup text NOT NULL DEFAULT '',
    price integer CHECK (price >= 0),
    harvester_pay integer CHECK (harvester_pay >= 0),
    runner_pay integer CHECK (runner_pay >= 0),
    seeker_id text NOT NULL,
    seeker_name text NOT NULL,
    broker_id text,
    broker_name text,
    harvester_id text,
    harvester_name text,
    runner_id text,
    runner_name text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  -- Added after the board went live.
  ALTER TABLE requests
    ADD COLUMN IF NOT EXISTS destination_spot text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS pickup_spot text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS dropped_by text NOT NULL DEFAULT '',
    -- True while the pickup is where the harvester left it, and not where a runner moved it.
    ADD COLUMN IF NOT EXISTS pickup_by_harvester boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS needed_by timestamptz,
    ADD COLUMN IF NOT EXISTS escort boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
    -- The seeker's word on a delivered job: one to three, and a line.
    ADD COLUMN IF NOT EXISTS thanks smallint CHECK (thanks BETWEEN 1 AND 3),
    ADD COLUMN IF NOT EXISTS thanks_note text NOT NULL DEFAULT '';
  CREATE INDEX IF NOT EXISTS requests_status ON requests (status, id);
  -- How many requests a seeker has open, and how many they posted in a day. The lock makes requests
  -- sent at the same moment wait for each other, so that each one counts the one before it.
  CREATE OR REPLACE FUNCTION seeker_load(seeker text, OUT live bigint, OUT today bigint) LANGUAGE plpgsql VOLATILE AS $$
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('seeker ' || seeker, 0));
    SELECT count(*) FILTER (WHERE status NOT IN ('closed', 'withdrawn', 'called-off')),
        count(*) FILTER (WHERE created_at > now() - interval '1 day')
      INTO live, today FROM requests WHERE seeker_id = seeker;
  END $$;
  REVOKE ALL ON FUNCTION seeker_load(text) FROM PUBLIC;
  -- The host can offer other ways in, such as a public web API. With no policy, only the
  -- table's owner, which is this site, can read or change a row.
  ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
  -- Said between the people on one job. Erased when the job ends.
  CREATE TABLE IF NOT EXISTS job_messages (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job integer NOT NULL,
    sender_id text NOT NULL,
    part text NOT NULL,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS job_messages_job ON job_messages (job, id);
  ALTER TABLE job_messages ENABLE ROW LEVEL SECURITY;
  CREATE TABLE IF NOT EXISTS claims (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('recruit', 'callout')),
    status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'confirmed', 'refused')),
    subject text NOT NULL,
    member_id text NOT NULL,
    member_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS claims_member ON claims (member_id, status);
  -- How many claims a member has waiting, with the same kind of lock as seeker_load.
  CREATE OR REPLACE FUNCTION claims_waiting(member text, OUT waiting bigint) LANGUAGE plpgsql VOLATILE AS $$
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('claims ' || member, 0));
    SELECT count(*) INTO waiting FROM claims WHERE member_id = member AND status = 'waiting';
  END $$;
  REVOKE ALL ON FUNCTION claims_waiting(text) FROM PUBLIC;
  -- A recruit counts once, whoever claims them.
  CREATE UNIQUE INDEX IF NOT EXISTS claims_one_recruit ON claims (lower(subject)) WHERE kind = 'recruit' AND status = 'confirmed';
  ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
  -- The treasury's ledger. It only writes down what moved by hand inside the game.
  CREATE TABLE IF NOT EXISTS money (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('in', 'owe', 'out')),
    member_id text NOT NULL,
    member_name text NOT NULL,
    amount bigint NOT NULL CHECK (amount > 0),
    job integer,
    note text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS money_member ON money (member_id, id);
  -- A job is turned into each kind of debt once: one per part, or one refund.
  CREATE UNIQUE INDEX IF NOT EXISTS money_once ON money (job, note) WHERE kind = 'owe' AND job IS NOT NULL;
  -- What a member is owed, with the same kind of lock as seeker_load.
  CREATE OR REPLACE FUNCTION money_due(member text, OUT owed bigint) LANGUAGE plpgsql VOLATILE AS $$
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('money ' || member, 0));
    SELECT coalesce(sum(CASE kind WHEN 'owe' THEN amount WHEN 'out' THEN -amount END), 0)
      INTO owed FROM money WHERE member_id = member;
  END $$;
  REVOKE ALL ON FUNCTION money_due(text) FROM PUBLIC;
  ALTER TABLE money ENABLE ROW LEVEL SECURITY;
  -- Which Discord notices went out lately, so that doing and undoing cannot ping a role all day.
  CREATE TABLE IF NOT EXISTS notices (
    job integer NOT NULL,
    what text NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (job, what)
  );
  ALTER TABLE notices ENABLE ROW LEVEL SECURITY;
  -- Members who asked for their new ranks to be called out, and the highest already seen.
  CREATE TABLE IF NOT EXISTS shoutouts (
    member_id text PRIMARY KEY,
    seen jsonb NOT NULL
  );
  ALTER TABLE shoutouts ENABLE ROW LEVEL SECURITY;
  -- Operations and who has taken a seat. Old ones are removed when a new one is posted.
  CREATE TABLE IF NOT EXISTS ops (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title text NOT NULL,
    starts_at timestamptz NOT NULL,
    closed boolean NOT NULL DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS op_seats (
    op_id integer NOT NULL REFERENCES ops ON DELETE CASCADE,
    member_id text NOT NULL,
    member_name text NOT NULL,
    seat text NOT NULL,
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (op_id, member_id)
  );
  ALTER TABLE ops ENABLE ROW LEVEL SECURITY;
  ALTER TABLE op_seats ENABLE ROW LEVEL SECURITY;
  -- Who says they are on, and until when.
  CREATE TABLE IF NOT EXISTS ready (
    member_id text PRIMARY KEY,
    member_name text NOT NULL,
    parts text NOT NULL,
    until timestamptz NOT NULL
  );
  ALTER TABLE ready ENABLE ROW LEVEL SECURITY;
  -- A crew split while the Architekt is still choosing the crew. What it wrote stays in money.
  CREATE TABLE IF NOT EXISTS splits (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    total bigint NOT NULL CHECK (total > 0),
    percent integer NOT NULL CHECK (percent BETWEEN 0 AND 100),
    crew jsonb NOT NULL DEFAULT '[]',
    recorded boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE splits ENABLE ROW LEVEL SECURITY;
  -- Members who finished the trail and chose to say so.
  CREATE TABLE IF NOT EXISTS keyholders (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season text NOT NULL,
    member_id text NOT NULL,
    member_name text NOT NULL,
    finished_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (season, member_id)
  );
  ALTER TABLE keyholders ENABLE ROW LEVEL SECURITY;
`;

let pool: pg.Pool | undefined;
let ready: Promise<unknown> | undefined;

/** The board stays closed until it has a database. */
export const boardIsOpen = () => Boolean(getSecret('DATABASE_URL'));

function connect(): pg.Pool {
  const url = new URL(getSecret('DATABASE_URL')!);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  // Off this computer, always encrypt and always check who is answering.
  if (!local) url.searchParams.set('sslmode', 'verify-full');
  const made = new pg.Pool({
    connectionString: url.href,
    max: 3,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 8000,
    query_timeout: 8000,
  });
  // A dropped idle connection must not stop the server. The next query opens another.
  made.on('error', () => console.error('The database closed an idle connection'));
  attachDatabasePool(made);
  return made;
}

export async function query<Row extends pg.QueryResultRow>(text: string, values: unknown[]): Promise<Row[]> {
  pool ??= connect();
  ready ??= pool.query(SCHEMA);
  try {
    await ready;
  } catch (error) {
    ready = undefined; // Try again on the next visit.
    throw error;
  }
  return (await pool.query<Row>(text, values)).rows;
}

/** Database errors can quote what a member wrote, so only the code is logged. */
export function logFault(error: unknown): void {
  const code = error instanceof Error && 'code' in error ? String(error.code) : 'no code';
  console.error('The board could not use its database:', code);
}
