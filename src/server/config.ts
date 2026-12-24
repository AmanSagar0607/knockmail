import process from "node:process";
import { parseConfig } from "./config-schema";

// Node-only entry point. Never pass this object (which contains secrets) to clients.
export function getConfig() {
  return parseConfig(process.env);
}
