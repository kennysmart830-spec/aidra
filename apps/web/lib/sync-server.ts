import "server-only";
import type { SyncInput } from "@aidra/core";
import { and, asc, eq, gt } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { db, schema } from "./db";

const { syncEvents } = schema;

export interface SyncEventRow {
  seq: number;
  entity: string;
  entityId: string;
  op: string;
  data: unknown;
  originDeviceId: string | null;
  at: string;
}

/**
 * Appends one change to the user's change log with the next seq number.
 * The (user_id, seq) unique index makes two simultaneous writers safe: the
 * loser gets a conflict and retries with the following number.
 */
export async function appendSyncEvent(
  userId: string,
  input: SyncInput,
  originDeviceId: string | null,
): Promise<SyncEventRow> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const result = await db.execute(sql`
        insert into sync_events (user_id, seq, entity, entity_id, op, data, origin_device_id)
        select ${userId}, coalesce(max(seq), 0) + 1, ${input.entity}, ${input.entityId}, ${input.op},
               ${input.data === undefined ? null : JSON.stringify(input.data)}::jsonb, ${originDeviceId}
        from sync_events where user_id = ${userId}
        returning seq, entity, entity_id as "entityId", op, data, origin_device_id as "originDeviceId", at
      `);
      const row = result.rows[0] as unknown as SyncEventRow | undefined;
      if (row) return { ...row, seq: Number(row.seq) };
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "23505") throw error; // not a seq conflict
    }
  }
  throw new Error("Could not record the change; please try again.");
}

/** Changes after a given seq, oldest first. */
export async function eventsAfter(userId: string, after: number, limit = 500): Promise<SyncEventRow[]> {
  const rows = await db
    .select({
      seq: syncEvents.seq,
      entity: syncEvents.entity,
      entityId: syncEvents.entityId,
      op: syncEvents.op,
      data: syncEvents.data,
      originDeviceId: syncEvents.originDeviceId,
      at: syncEvents.at,
    })
    .from(syncEvents)
    .where(and(eq(syncEvents.userId, userId), gt(syncEvents.seq, after)))
    .orderBy(asc(syncEvents.seq))
    .limit(limit);
  return rows.map((r) => ({ ...r, seq: Number(r.seq), at: r.at.toISOString() }));
}

export function parseAfter(value: string | null): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}
