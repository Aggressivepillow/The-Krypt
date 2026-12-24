/**
 * Puts a downloaded ledger back into a database. It adds only what is missing and changes nothing
 * that is there. The site must have opened the board once on that database, so the tables exist.
 *
 * $env:DATABASE_URL = '...'; node scripts/restore.ts krypt-ledger-2027-01-01.json
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

type Row = Record<string, unknown>;
const ended = ['closed', 'withdrawn', 'called-off'];

const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) {
  console.error('Give the ledger file, and set DATABASE_URL.');
  process.exit(1);
}
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') url.searchParams.set('sslmode', 'verify-full');
const ledger = JSON.parse(readFileSync(file, 'utf8')) as { requests: Row[]; claims: Row[]; money?: Row[] };

const client = new pg.Client({ connectionString: url.href });
await client.connect();
try {
  await client.query('BEGIN');
  for (const table of ['requests', 'claims', 'money'] as const) {
    let added = 0;
    // A file from before the treasury ledger has no money in it.
    const rows = ledger[table] ?? [];
    for (let row of rows) {
      // An unfinished job cannot go on: its places were never copied.
      if (table === 'requests') {
        const status = ended.includes(String(row.status)) ? row.status : 'called-off';
        row = { ...row, status, details: '', destination: '' };
      }
      const columns = Object.keys(row);
      if (!columns.every((column) => /^[a-z_]+$/.test(column))) throw new Error('This is not a ledger file.');
      const places = columns.map((_, i) => '$' + (i + 1));
      const done = await client.query(
        'INSERT INTO ' + table + ' (' + columns.join(', ') + ') OVERRIDING SYSTEM VALUE VALUES (' +
          places.join(', ') + ') ON CONFLICT DO NOTHING',
        Object.values(row),
      );
      added += done.rowCount ?? 0;
    }
    // New entries must be numbered after the restored ones.
    await client.query(
      "SELECT setval(pg_get_serial_sequence('" + table + "', 'id'), max(id)) FROM " + table + ' HAVING count(*) > 0',
    );
    console.log(table + ': ' + added + ' added, ' + (rows.length - added) + ' already there');
  }
  await client.query('COMMIT');
} finally {
  await client.end();
}
