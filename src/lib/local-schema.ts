import { db } from "./db";

/**
 * The desktop edition ships a prebuilt SQLite file and has no Prisma CLI or
 * migrations folder, so `prisma db push` never runs on a user's machine. Adding
 * a column in a later release would otherwise break an in-place upgrade with
 * "no such column". Each entry here is applied once, guarded by PRAGMA.
 */
const ADDED_COLUMNS: Array<[table: string, column: string, definition: string]> = [
  ["Company", "deletedAt", "DATETIME"],
];

export async function upgradeLocalSchema(): Promise<void> {
  for (const [table, column, definition] of ADDED_COLUMNS) {
    const info = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `PRAGMA table_info("${table}")`
    );
    if (!Array.isArray(info) || info.length === 0) continue;
    if (info.some((row) => row.name === column)) continue;
    await db.$executeRawUnsafe(
      `ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`
    );
  }
}
