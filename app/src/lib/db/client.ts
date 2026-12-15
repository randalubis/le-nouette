import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// node-postgres on Supabase's transaction pooler (port 6543).
// - Transaction mode, not session mode (5432): session mode allows only pool_size (15) clients in total, and Vercel instances,
//   frozen ones included, keep their sockets open. Production hit "EMAXCONNSESSION max clients reached" (0.30.6).
// - node-postgres, not postgres-js: postgres-js pipelines queries on one connection (max_pipeline:1 still allows two, and 0
//   breaks transactions). Through Supavisor's transaction mode, pipelined answers were lost or sent to the wrong request
//   (30s hangs, "toISOString is not a function"). node-postgres sends one query at a time per connection.
// - max:3 per instance; idle connections close after 10s; connecting fails after 10s instead of hanging.
// node-postgres never uses prepared statements unless a query is given a name, so the pooler needs no extra option.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
export const db = drizzle(pool, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
