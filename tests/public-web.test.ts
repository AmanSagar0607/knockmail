import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { assertPublicUrl, createPublicTransport, isPublicAddress, validatedAddresses } from "../src/server/network/public-web";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(), calls: [] as Record<string, unknown>[],
  responses: [] as { status: number; headers?: Record<string, string>; body?: string }[],
}));
vi.mock("node:dns/promises", () => ({ lookup: mocks.resolve }));
vi.mock("node:https", () => ({
  request: (options: Record<string, unknown>, callback: (response: unknown) => void) => {
    mocks.calls.push(options);
    const req = new EventEmitter() as EventEmitter & { end: () => void };
    req.end = () => queueMicrotask(() => {
      const spec = mocks.responses.shift() ?? { status: 404 };
      const response = Object.assign(new PassThrough(), { statusCode: spec.status, headers: { "content-type": "text/html", ...spec.headers } });
      callback(response);
      if (!response.destroyed) response.end(spec.body ?? "");
    });
    return req;
  },
}));
beforeEach(() => {
  mocks.calls.length = 0;
  mocks.responses.length = 0;
  mocks.resolve.mockResolvedValue([{ address: "93.184.215.14", family: 4 }]);
});
afterEach(() => vi.clearAllMocks());
const options = () => ({ signal: AbortSignal.timeout(1000) });

describe("public network boundary", () => {
  it("rejects non-public IPv4, IPv6, mapped and metadata ranges", () => {
    for (const address of ["127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "192.0.2.1", "198.18.0.1", "198.51.100.2", "203.0.113.1", "224.0.0.1", "240.1.1.1", "::1", "::", "fe80::1", "fc00::1", "::ffff:8.8.8.8", "::ffff:127.0.0.1", "2001:db8::1"]) expect(isPublicAddress(address), address).toBe(false);
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
  });
  it("rejects mixed DNS answers and cancellation", async () => {
    await expect(validatedAddresses("example.org", options().signal, async () => [{ address: "127.0.0.1", family: 4 }])).rejects.toMatchObject({ code: "blocked", reason: "non_public_dns" });
    await expect(validatedAddresses("example.org", options().signal, async () => [{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.1", family: 4 }])).rejects.toMatchObject({ code: "blocked" });
    await expect(validatedAddresses("example.org", AbortSignal.timeout(10), () => new Promise(() => {}))).rejects.toMatchObject({ code: "timeout" });
  });
  it("pins the connection to a checked address while retaining TLS hostname verification", async () => {
    mocks.responses.push({ status: 200, body: "safe" });
    const result = await createPublicTransport("example.org")(new URL("https://example.org/"), options());
    expect(result.body).toBe("safe");
    expect(mocks.calls[0]).toMatchObject({ hostname: "93.184.215.14", servername: "example.org", rejectUnauthorized: true, agent: false, headers: { Host: "example.org", "Accept-Encoding": "identity" } });
    expect(mocks.calls[0].checkServerIdentity).toBeTypeOf("function");
  });
  it("blocks redirects to private, other-domain and insecure destinations before requesting them", async () => {
    for (const location of ["https://127.0.0.1/", "http://example.org/team", "https://other.org/team", "https://example.org:8443/team"]) {
      mocks.responses.push({ status: 302, headers: { location } });
      const count = mocks.calls.length;
      await expect(createPublicTransport("example.org")(new URL("https://example.org/"), options())).rejects.toMatchObject({ code: "blocked" });
      expect(mocks.calls.length).toBe(count + 1);
    }
  });
  it("revalidates DNS and robots callbacks on every redirect and blocks rebinding", async () => {
    mocks.responses.push({ status: 302, headers: { location: "/team" } });
    mocks.resolve.mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }]).mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]);
    const beforeRequest = vi.fn(async () => {});
    await expect(createPublicTransport("example.org")(new URL("https://example.org/"), { ...options(), beforeRequest })).rejects.toMatchObject({ code: "blocked" });
    expect(beforeRequest).toHaveBeenCalledTimes(2);
    expect(mocks.calls).toHaveLength(1);
  });
  it("rejects oversized and compressed responses and bounds redirects and requests", async () => {
    for (const spec of [{ status: 200, body: "x".repeat(1024 * 1024 + 1) }, { status: 200, headers: { "content-encoding": "gzip" } }]) {
      mocks.responses.push(spec);
      await expect(createPublicTransport("example.org")(new URL("https://example.org/"), options())).rejects.toMatchObject({ code: spec.body ? "too_large" : "unsupported" });
    }
    mocks.responses.push(...Array.from({ length: 3 }, () => ({ status: 302, headers: { location: "/team" } })));
    await expect(createPublicTransport("example.org")(new URL("https://example.org/"), options())).rejects.toMatchObject({ code: "blocked" });
    const transport = createPublicTransport("example.org");
    for (let i = 0; i < 12; i++) await transport(new URL("https://example.org/"), options());
    await expect(transport(new URL("https://example.org/"), options())).rejects.toMatchObject({ code: "budget" });
  });
  it("rejects credentials, query strings and nonstandard ports", () => {
    for (const value of ["https://user:pass@example.org/", "https://example.org/?q=private", "https://example.org:8443/"]) expect(() => assertPublicUrl(new URL(value), "example.org")).toThrow();
  });
});
