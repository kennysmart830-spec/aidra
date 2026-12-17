import "server-only";
import { headers } from "next/headers";
import { auth, type Session } from "./auth";
import { databaseConfigured } from "./db";

/** The signed-in user for a server component or route, or null. */
export async function currentSession(): Promise<Session | null> {
  if (!databaseConfigured) return null;
  try {
    return await auth.api.getSession({ headers: await headers() });
  } catch {
    return null;
  }
}

/** For API routes: the session, or a 401 response to return. */
export async function requireSession(): Promise<
  { session: Session; response?: undefined } | { session?: undefined; response: Response }
> {
  const session = await currentSession();
  if (!session) {
    return { response: Response.json({ error: "Please sign in." }, { status: 401 }) };
  }
  return { session };
}
