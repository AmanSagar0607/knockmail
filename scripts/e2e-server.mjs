import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Only the explicitly selected local test or preview database is migrated here.
process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("base64");
mkdirSync(dirname(process.env.WAITLIST_DB_PATH), { recursive: true });
const { auth } = await import("../src/lib/auth.ts");
const { getMigrations } = await import("better-auth/db/migration");
await (await getMigrations(auth.options)).runMigrations();
const compiled = process.env.KNOCKMAIL_COMPILED_TESTS === "true";
if (compiled) {
  const build = spawn(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
    stdio: "inherit", env: { ...process.env, NODE_ENV: "production" },
  });
  const code = await new Promise(resolve => build.on("exit", resolve));
  if (code !== 0) process.exit(Number(code) || 1);
}
// Development policy permits this local HTTP origin. Production release policy has separate tests.
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", compiled ? "start" : "dev", "--hostname", "127.0.0.1", "--port", process.env.PORT || "3100"], {
  stdio: "inherit", env: process.env,
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", code => process.exit(code ?? 0));
