import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Supabase's transaction pooler (Supavisor) has a small fixed pool shared by every Vercel instance, and each instance used to
// open up to 10 connections. A burst of instances (the Invoice tab fires ~20 prefetches) probably exhausts it, so every page queues.
// - prepare:false: the transaction pooler doesn't support prepared statements.
// - max_pipeline:1: never send several queries down one connection at once (default 100); the pooler mixes up their results.
//   Missing from postgres-js's typings, hence the cast.
// - max:3: loadState's 10 reads still finish quickly, and a transaction only ever holds one connection.
// - idle_timeout/connect_timeout: free idle connections after 10s (frozen instances kept theirs) and fail fast instead of hanging.
// TEMPORARY (0.30.4): production requests hang for 300s without a database error. A connection that stays open 20s after its
// last query was sent cannot be idle (idle_timeout closes idle ones after 10s), so it is stuck waiting for an answer. Log it once.
// No [db-watch] line during a hang means the query was never sent. Remove once the cause is fixed.
// Side effect: a debug function makes postgres-js attach query text and parameters to query errors.
const lastSent = new Map<number, { at: number; query: string }>();
setInterval(() => {
  for (const [id, s] of lastSent) {
    if (Date.now() - s.at < 20_000) continue;
    console.warn(`[db-watch] connection ${id} open ${Math.round((Date.now() - s.at) / 1000)}s after its last query was sent: ${s.query}`);
    lastSent.delete(id);
  }
}, 5_000).unref();
const sql = postgres(process.env.DATABASE_URL!, {
  prepare: false, max_pipeline: 1, max: 3, idle_timeout: 10, connect_timeout: 10,
  debug: (id: number, query: string) => { lastSent.set(id, { at: Date.now(), query: query.slice(0, 80) }); },
  onclose: (id: number) => { lastSent.delete(id); },
} as postgres.Options<Record<string, never>>);
export const db = drizzle(sql, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
