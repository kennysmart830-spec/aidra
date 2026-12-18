import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

export interface Profile {
  name: string;
  email: string;
  timeZone: string;
  sleepHour: number;
  wakeHour: number;
  assistantName: string;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const [row] = await db
    .select({
      name: schema.users.name,
      email: schema.users.email,
      timeZone: schema.users.timeZone,
      sleepHour: schema.users.sleepHour,
      wakeHour: schema.users.wakeHour,
      assistantName: schema.users.assistantName,
    })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);
  return row ?? null;
}

/** True when the time zone is one this server's clock understands. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
