import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Supabase pooler: session mode (5432), not transaction mode (6543).
// In transaction mode Supavisor hands each query to whichever backend is free. postgres-js pipelines queries on one connection
// (max_pipeline:1 still allows two in flight), and production saw answers lost or delivered to the wrong client: queries that
// Postgres had finished hung for 30s, and other requests got rows of the wrong shape ("toISOString is not a function").
// Session mode pins one backend to each client connection, so pipelined answers always come back on the socket that asked.
// ponytail: port swap here instead of a second env var; a local DATABASE_URL has no :6543 and is left unchanged.
const url = process.env.DATABASE_URL!.replace(".pooler.supabase.com:6543/", ".pooler.supabase.com:5432/");

// - prepare:false: kept from transaction mode; harmless in session mode.
// - max:3: session mode counts every client connection against the pooler's pool size, so keep each instance small.
// - idle_timeout/connect_timeout: free idle connections after 10s (frozen instances kept theirs) and fail fast instead of hanging.
const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 10, connect_timeout: 10 });
export const db = drizzle(sql, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
