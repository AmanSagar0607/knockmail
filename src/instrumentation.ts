export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getConfig } = await import("./server/config");
    const config = getConfig();
    if (config.discovery.jobs && process.env.NEXT_PHASE !== "phase-production-build") {
      const { startDiscoveryWorker } = await import("./server/discovery/jobs");
      startDiscoveryWorker();
    }
  }
}
