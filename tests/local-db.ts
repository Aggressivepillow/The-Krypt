/** A throwaway Postgres in memory, for the tests and for development. It is empty at every start. */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const server = new PGLiteSocketServer({ db: await PGlite.create(), port: 4331, host: 'localhost', maxConnections: 10 });
await server.start();
console.log('Database ready: postgres://postgres@localhost:4331/postgres');
