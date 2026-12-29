import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { prepareLocalEnvironment } from "../scripts/setup-local.mjs";

const directories: string[] = [];
function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "knockmail-setup-"));
  directories.push(directory);
  writeFileSync(join(directory, ".env.example"), readFileSync(".env.example"));
  return directory;
}
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

describe("local MVP setup", () => {
  it("creates stable private credentials without replacing existing settings", () => {
    const directory = fixture();
    const first = prepareLocalEnvironment(directory, {});
    expect(first.environment.BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(first.environment.ADMIN_EXPORT_TOKEN.length).toBeGreaterThanOrEqual(32);
    const before = readFileSync(first.destination, "utf8");
    expect(prepareLocalEnvironment(directory, {}).environment).toEqual(first.environment);
    expect(readFileSync(first.destination, "utf8")).toBe(before);
  });
  it("honors environment precedence and rejects short credentials without overwriting them", () => {
    const directory = fixture();
    writeFileSync(join(directory, ".env"), "APP_RELEASE_MODE=waitlist\nBETTER_AUTH_SECRET=short\n");
    expect(() => prepareLocalEnvironment(directory, {})).toThrow(/32 characters/);
    expect(readFileSync(join(directory, ".env"), "utf8")).toContain("BETTER_AUTH_SECRET=short");
    const secret = "test-fixture-only-credential-32-characters";
    writeFileSync(join(directory, ".env.local"), `BETTER_AUTH_SECRET=${secret}\nADMIN_EXPORT_TOKEN=${secret}\n`);
    const prepared = prepareLocalEnvironment(directory, { APP_ORIGIN: "http://localhost:3200" });
    expect(prepared.environment.APP_RELEASE_MODE).toBe("waitlist");
    expect(prepared.environment.APP_ORIGIN).toBe("http://localhost:3200");
    expect(prepared.environment.BETTER_AUTH_SECRET).toBe(secret);
  });
  it("migrates a fresh isolated database and reruns without creating accounts", () => {
    const directory = fixture();
    const databasePath = join(directory, "application.sqlite");
    const env = { ...process.env, WAITLIST_DB_PATH: databasePath, BETTER_AUTH_SECRET: "", ADMIN_EXPORT_TOKEN: "" };
    let configuration: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = spawnSync(process.execPath, [resolve("scripts/setup-local.mjs")], { cwd: directory, env, encoding: "utf8" });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain("Authentication tables migrated");
      const local = prepareLocalEnvironment(directory, {});
      expect(result.stdout).not.toContain(local.environment.BETTER_AUTH_SECRET);
      const current = readFileSync(local.destination, "utf8");
      if (configuration) expect(current).toBe(configuration);
      configuration = current;
    }
    const database = new DatabaseSync(databasePath);
    try {
      expect(database.prepare('SELECT count(*) AS count FROM "user"').get()?.count).toBe(0);
      expect(database.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name)).toEqual(expect.arrayContaining(["user", "session", "account", "verification"]));
    } finally { database.close(); }
  });
});
