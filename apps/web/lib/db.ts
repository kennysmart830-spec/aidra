import "server-only";
import * as schema from "@aidra/db";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Database client. In production DATABASE_URL points at Neon and queries go
 * over HTTP. For local development and tests, a database on this machine
 * (localhost) is reached with a normal PostgreSQL connection instead.
 * Without DATABASE_URL the app still builds and the demo pages work.
 */
const url = process.env.DATABASE_URL;

export const databaseConfigured = Boolean(url);

const isLocal = Boolean(url && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url));

function createDb() {
  const neonDb = drizzle(neon(url ?? "postgresql://not-configured@localhost/none"), { schema });
  if (!isLocal) return neonDb;
  // Same query API; the local driver returns results in the same shape for our use.
  return drizzleNodePg(new Pool({ connectionString: url }), { schema }) as unknown as typeof neonDb;
}

export const db = createDb();

export { schema };
