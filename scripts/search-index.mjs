import "./register-typescript.mjs";
const { main } = await import("../src/server/search/cli.ts");
try { await main(process.argv.slice(2)); }
catch (error) { console.error(error instanceof Error ? error.message : "Search index command failed."); process.exitCode = 1; }
