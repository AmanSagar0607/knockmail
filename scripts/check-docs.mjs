import { readdir, readFile, access } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const failures = [];
async function exists(file, source) {
  try { await access(file); }
  catch { failures.push(`${source}: missing ${path.relative(root, file)}`); }
}
async function walk(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const target = path.join(folder, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
  }));
  return nested.flat();
}
const context = JSON.parse(await readFile("docs/agents/context.json", "utf8"));
if (context.schemaVersion !== 1) failures.push("Unsupported context schemaVersion");
for (const target of Object.values(context.entrypoints)) await exists(path.resolve(root, target), "context.json");
const files = ["README.md", "AGENTS.md", "DESIGN.md", "document.md", "CLAUDE.md", "THIRD_PARTY_NOTICES.md", ...await walk("docs"), ...await walk(".agents/skills/knockmail-design-system")].filter(file => file.endsWith(".md"));
for (const file of files) {
  const contents = await readFile(file, "utf8");
  for (const match of contents.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
    await exists(path.resolve(path.dirname(file), target.split("#")[0]), file);
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else console.log(`Checked ${files.length} Markdown files and context entrypoints; no missing local links.`);
