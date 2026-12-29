import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";

// Match Next's development-file precedence without exposing credentials in output.
/** @param {string} directory @param {Record<string, string | undefined>} inherited */
export function prepareLocalEnvironment(directory, inherited = process.env) {
  const names = [".env", ".env.development", ".env.local", ".env.development.local"];
  if (!names.some(name => existsSync(resolve(directory, name)))) {
    writeFileSync(resolve(directory, ".env.local"), readFileSync(resolve(directory, ".env.example")), { flag: "wx", mode: 0o600 });
  }
  const present = names.filter(name => existsSync(resolve(directory, name)));
  const overrides = Object.fromEntries(Object.entries(inherited).filter(([key, value]) => value !== undefined && (!(key === "BETTER_AUTH_SECRET" || key === "ADMIN_EXPORT_TOKEN") || value !== "")));
  const environment = Object.assign({}, ...present.map(name => parseEnv(readFileSync(resolve(directory, name), "utf8"))), overrides);
  const destination = resolve(directory, present.at(-1));
  for (const key of ["BETTER_AUTH_SECRET", "ADMIN_EXPORT_TOKEN"]) {
    if (environment[key] && environment[key].length < 32) {
      throw new Error(`${key} must contain at least 32 characters. Existing credentials were preserved.`);
    }
  }
  for (const key of ["BETTER_AUTH_SECRET", "ADMIN_EXPORT_TOKEN"]) {
    if (!environment[key]) {
      environment[key] = randomBytes(32).toString("base64url");
      appendFileSync(destination, `\n${key}=${environment[key]}\n`, { mode: 0o600 });
    }
  }
  return { environment, destination };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { environment } = prepareLocalEnvironment(process.cwd());
    Object.assign(process.env, environment);
    const { auth } = await import("../src/lib/auth.ts");
    const { getMigrations } = await import("better-auth/db/migration");
    await (await getMigrations(auth.options)).runMigrations();
    console.log("Local environment ready. Authentication tables migrated; existing records preserved.");
    console.log("Credentials remain in your ignored environment file. Start the application with pnpm dev.");
  } catch {
    console.error("Local setup failed. Check environment credential lengths, database access and the setup instructions in README.md. Existing nonempty credentials were preserved.");
    process.exitCode = 1;
  }
}
