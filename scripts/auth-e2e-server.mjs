import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";

process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("base64");
mkdirSync(dirname(process.env.WAITLIST_DB_PATH), { recursive: true });
const { auth } = await import("../src/lib/auth.ts");
const { getMigrations } = await import("better-auth/db/migration");
await (await getMigrations(auth.options)).runMigrations();
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--port", process.env.PORT || "3104"], { stdio: "inherit", env: process.env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { server.kill(signal); });
server.on("exit", code => process.exit(code ?? 0));
