/** A throwaway Postgres in memory, for the tests and for development. It is empty at every start. */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const server = new PGLiteSocketServer({ db: await PGlite.create(), port: 4331, host: 'localhost', maxConnections: 10 });

// PGlite has one session for every connection, and the socket server takes turns message by message.
// A query is several messages (Parse, Bind, Execute, Sync), so another connection's query could get in
// between and the first would get the wrong rows. Hand the messages over together, when Sync arrives.
type Send = (from: number, message: Uint8Array, reply: (data: Uint8Array) => void) => Promise<unknown>;
const queue = (server as unknown as { queryQueue: { enqueue: Send } }).queryQueue;
const send = queue.enqueue.bind(queue);
const waiting = new Map<number, Parameters<Send>[]>();
const PARTS = new Set([...'PBDEC'].map((letter) => letter.charCodeAt(0)));
queue.enqueue = async (from, message, reply) => {
  const batch = waiting.get(from) ?? [];
  batch.push([from, message, reply]);
  if (PARTS.has(message[0]!)) {
    waiting.set(from, batch);
    return;
  }
  waiting.delete(from);
  await Promise.all(batch.map((part) => send(...part)));
};

await server.start();
console.log('Database ready: postgres://postgres@localhost:4331/postgres');
