import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const path = process.env.WAITLIST_DB_PATH || "./data/knockmail.sqlite";
if (path !== ":memory:") mkdirSync(dirname(resolve(/* turbopackIgnore: true */ path)), { recursive: true, mode: 0o700 });
const database = new DatabaseSync(path, { timeout: 2000 });
database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

export const auth = betterAuth({
  database,
  baseURL: process.env.BETTER_AUTH_URL || process.env.APP_ORIGIN || "http://localhost:3000",
  emailAndPassword: { enabled: true },
  socialProviders: {
    ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ? { github: { clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET } } : {}),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } } : {}),
  },
  plugins: [nextCookies()],
});
