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
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max_pipeline: 1, max: 3, idle_timeout: 10, connect_timeout: 10 } as postgres.Options<Record<string, never>>);
export const db = drizzle(sql, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
