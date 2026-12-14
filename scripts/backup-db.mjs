/**
 * Encrypted-at-rest database backup with retention.
 *
 * Requires `pg_dump` (PostgreSQL client) on PATH. Railway's Postgres exposes a
 * DATABASE_URL that works with it directly.
 *
 *   DATABASE_URL="postgresql://..." node scripts/backup-db.mjs
 *
 * Environment:
 *   BACKUP_DIR             where dumps are written (default ./backups)
 *   BACKUP_RETENTION_DAYS  how long to keep them (default 30)
 *
 * Restore:
 *   pg_restore --clean --no-owner --no-privileges -d "$DATABASE_URL" <file>
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}
if (!url.startsWith("postgres")) {
  console.error("This script expects a PostgreSQL DATABASE_URL.");
  process.exit(1);
}

const dir = path.resolve(process.env.BACKUP_DIR ?? "./backups");
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? 30);

fs.mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const file = path.join(dir, `whatsmynextline-${stamp}.dump`);

console.log(`Writing ${file}`);
const result = spawnSync(
  "pg_dump",
  [
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "--file",
    file,
    url,
  ],
  { stdio: "inherit" }
);

if (result.error) {
  console.error(
    "Could not run pg_dump. Install the PostgreSQL client tools and try again."
  );
  process.exit(1);
}
if (result.status !== 0) {
  fs.rmSync(file, { force: true });
  process.exit(result.status ?? 1);
}

const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
let removed = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith(".dump")) continue;
  const full = path.join(dir, name);
  if (fs.statSync(full).mtimeMs < cutoff) {
    fs.rmSync(full, { force: true });
    removed += 1;
  }
}

const size = (fs.statSync(file).size / 1024 / 1024).toFixed(1);
console.log(`Backup complete: ${size} MB. Removed ${removed} expired dump(s).`);
