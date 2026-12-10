import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const desktopServer = path.join(root, "desktop", "server");
const standalone = path.join(root, ".next", "standalone");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const prismaBin = path.join(root, "node_modules", "prisma", "build", "index.js");
const schemaPath = path.join(root, "prisma", "schema.prisma");

const env = {
  ...process.env,
  DESKTOP_BUILD: "1",
  // Baked into middleware at build time; the shell also sets it at runtime.
  LOCAL_EDITION: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};

function run(args, extraEnv = {}) {
  console.log(`\n> node ${args.join(" ")}`);
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...env, ...extraEnv },
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function copyIfMissing(source, target) {
  if (!fs.existsSync(source) || fs.existsSync(target)) return;
  fs.cpSync(source, target, { recursive: true });
}

// The desktop server is SQLite-only. The committed schema is SQLite; a prior
// production build may have switched it to PostgreSQL with db-provider.sh.
let schema = fs.readFileSync(schemaPath, "utf8");
if (!/provider\s*=\s*"sqlite"/.test(schema)) {
  if (!/provider\s*=\s*"postgresql"/.test(schema)) {
    throw new Error(
      "Desktop builds require provider = \"sqlite\" in prisma/schema.prisma."
    );
  }
  schema = schema.replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"');
  fs.writeFileSync(schemaPath, schema);
  console.log("Switched Prisma provider to sqlite for the desktop build.");
}

run([prismaBin, "generate"]);
run([nextBin, "build"]);

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  throw new Error(
    "Next standalone output was not created. Check next.config.js output."
  );
}

fs.rmSync(desktopServer, { recursive: true, force: true });
fs.mkdirSync(desktopServer, { recursive: true });
fs.cpSync(standalone, desktopServer, { recursive: true });

// Next's standalone server defaults to 0.0.0.0. This bundle only ever runs on
// the user's machine, so pin it to loopback even if it is started by hand.
const serverEntry = path.join(desktopServer, "server.js");
const serverSource = fs.readFileSync(serverEntry, "utf8");
const pinned = serverSource.replace(
  /process\.env\.HOSTNAME\s*\|\|\s*(['"])0\.0\.0\.0\1/,
  "process.env.HOSTNAME || '127.0.0.1'"
);
if (pinned === serverSource) {
  throw new Error("Could not pin the desktop server to 127.0.0.1.");
}
fs.writeFileSync(serverEntry, pinned);

const staticDir = path.join(root, ".next", "static");
if (fs.existsSync(staticDir)) {
  fs.cpSync(staticDir, path.join(desktopServer, ".next", "static"), {
    recursive: true,
  });
}

const publicDir = path.join(root, "public");
if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, path.join(desktopServer, "public"), {
    recursive: true,
  });
}

// Keep local secrets out of the installer.
for (const name of [".env", ".env.local", ".env.production"]) {
  fs.rmSync(path.join(desktopServer, name), { force: true });
}

// Prisma's engine and the two runtime parsers are easy to miss in a traced
// standalone bundle.
for (const pkg of [".prisma", "@prisma/client", "pdf-parse", "mammoth"]) {
  copyIfMissing(
    path.join(root, "node_modules", pkg),
    path.join(desktopServer, "node_modules", pkg)
  );
}

const engineSource = path.join(
  root,
  "node_modules",
  ".prisma",
  "client",
  "query_engine-windows.dll.node"
);
const engineTarget = path.join(
  desktopServer,
  "node_modules",
  ".prisma",
  "client",
  "query_engine-windows.dll.node"
);
if (fs.existsSync(engineSource)) {
  fs.mkdirSync(path.dirname(engineTarget), { recursive: true });
  fs.copyFileSync(engineSource, engineTarget);
}

// An empty schema-only database is copied to userData on first launch.
const templateDb = path.join(desktopServer, "template.db");
fs.rmSync(templateDb, { force: true });
run([prismaBin, "db", "push", "--skip-generate", "--accept-data-loss"], {
  DATABASE_URL: `file:${templateDb.replace(/\\/g, "/")}`,
});

for (const required of [
  path.join(desktopServer, "server.js"),
  path.join(desktopServer, ".next", "static"),
  templateDb,
  engineTarget,
]) {
  if (!fs.existsSync(required)) {
    throw new Error(`Desktop server bundle is missing: ${required}`);
  }
}

console.log(`\nDesktop server ready: ${desktopServer}`);
