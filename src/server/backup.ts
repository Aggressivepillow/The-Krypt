import { query } from './db';

/**
 * What the Architekt can keep in case the database is lost: enough to rebuild every member's rank
 * and the record of past jobs. The details and places of open jobs are left out, so that the file
 * never holds what the board promises to erase.
 */
const REQUESTS = `id, status, koffer, title, price, harvester_pay, runner_pay, seeker_id, seeker_name,
  broker_id, broker_name, harvester_id, harvester_name, runner_id, runner_name, dropped_by, created_at, updated_at,
  needed_by, escort, delivered_at, thanks`;
const CLAIMS = 'id, kind, status, subject, member_id, member_name, created_at, updated_at';
const MONEY = 'id, kind, member_id, member_name, amount::float8 AS amount, job, note, created_at';
const KEYHOLDERS = 'id, season, member_id, member_name, finished_at, created_at';

export async function readBackup() {
  const [requests, claims, money, keyholders] = await Promise.all([
    query(`SELECT ${REQUESTS} FROM requests ORDER BY id`, []),
    query(`SELECT ${CLAIMS} FROM claims ORDER BY id`, []),
    query(`SELECT ${MONEY} FROM money ORDER BY id`, []),
    query(`SELECT ${KEYHOLDERS} FROM keyholders ORDER BY id`, []),
  ]);
  return { requests, claims, money, keyholders };
}
