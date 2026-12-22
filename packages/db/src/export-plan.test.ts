import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { EXPORTED_TABLES, NOT_EXPORTED } from "./export-plan";
import * as schema from "./schema";

const tables = (Object.values(schema) as unknown[]).filter((t): t is PgTable => is(t, PgTable)).map((t) => getTableConfig(t));

describe("the data export covers every table with the user's data", () => {
  it("lists every table that has a user_id (or is the users table)", () => {
    const userTables = tables.filter((t) => t.name === "users" || t.columns.some((c) => c.name === "user_id")).map((t) => t.name);
    const missing = userTables.filter((name) => !(name in EXPORTED_TABLES) && !(name in NOT_EXPORTED));
    expect(missing, "Add these tables to EXPORTED_TABLES (or NOT_EXPORTED, with a reason)").toEqual([]);
  });

  it("names only tables that exist, and none twice", () => {
    const names = new Set(tables.map((t) => t.name));
    for (const name of [...Object.keys(EXPORTED_TABLES), ...Object.keys(NOT_EXPORTED)]) expect(names.has(name), name).toBe(true);
    expect(Object.keys(EXPORTED_TABLES).filter((n) => n in NOT_EXPORTED)).toEqual([]);
  });
});
