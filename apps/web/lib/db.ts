import "server-only";
import * as schema from "@aidra/db";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

/**
 * Database client (Neon over HTTP). DATABASE_URL is set in Vercel's
 * environment settings, never in code. Without it, the app still builds
 * and the demo pages work; database calls fail with a clear error.
 */
const url = process.env.DATABASE_URL;

export const databaseConfigured = Boolean(url);

export const db = drizzle(neon(url ?? "postgresql://not-configured@localhost/none"), { schema });

export { schema };
