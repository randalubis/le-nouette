import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// prepare:false is required against Supabase's transaction pooler, which doesn't support prepared statements.
// max_pipeline:1 stops postgres-js sending several queries down one connection at once (its default is 100). The pooler
// cannot track pipelined queries: loadState's 10 parallel reads came back with missing or mis-typed columns (0.30.2).
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max_pipeline: 1 } as postgres.Options<Record<string, never>>); // max_pipeline is real but missing from the typings
export const db = drizzle(sql, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
