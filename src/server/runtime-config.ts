import { getConfig } from "./config";
import { openWaitlist } from "./waitlist/store";

export function getRuntimeConfig() {
  const config = getConfig();
  // Operator emergency pins always override persisted admin settings.
  if (config.mode === "maintenance" || config.mode === "private_beta") return config;
  try {
    const store = openWaitlist(config.databasePath);
    try {
      const { mode } = store.releaseSettings();
      return mode ? { ...config, mode } : config;
    } finally { store.close(); }
  } catch {
    console.error("release_settings_unavailable");
    return { ...config, mode: "maintenance" as const };
  }
}
