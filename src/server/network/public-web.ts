import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { checkServerIdentity } from "node:tls";
import ipaddr from "ipaddr.js";

export class PublicWebError extends Error {
  constructor(public code: "blocked" | "timeout" | "unavailable" | "too_large" | "unsupported" | "budget", public reason?: "non_public_dns") { super(code); }
}
export type PublicDocument = { url: string; status: number; body: string; contentType: string };
export type PublicTransport = (url: URL, options: {
  signal: AbortSignal; beforeRequest?: (url: URL) => Promise<void>;
}) => Promise<PublicDocument>;
export const CRAWLER_AGENT = "KnockMailBot";

export function isPublicAddress(address: string) {
  try {
    const ip = ipaddr.parse(address);
    return ip.range() === "unicast" && (ip.kind() === "ipv4" || ip.match(ipaddr.parse("2000::"), 3));
  } catch { return false; }
}

export function assertPublicUrl(url: URL, domain: string) {
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
    ![domain, `www.${domain}`].includes(url.hostname) || url.hash || url.search || url.href.length > 2048) throw new PublicWebError("blocked");
}

export async function validatedAddresses(hostname: string, signal: AbortSignal,
  resolve = (host: string) => lookup(host, { all: true, verbatim: true })) {
  signal.throwIfAborted();
  const addresses = await abortable(resolve(hostname), signal);
  if (!addresses.length || addresses.some(item => !isPublicAddress(item.address))) throw new PublicWebError("blocked", "non_public_dns");
  return addresses;
}

export function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => reject(new PublicWebError("timeout"));
    signal.addEventListener("abort", abort, { once: true });
    operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

// Connect directly to a validated IP. SNI, Host and certificate checks retain the original hostname.
function pinnedGet(url: URL, address: { address: string; family: number }, signal: AbortSignal): Promise<PublicDocument & { location?: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, result?: PublicDocument & { location?: string }) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(result!);
    };
    const req = request({
      hostname: address.address, family: address.family, port: 443, servername: url.hostname,
      path: url.pathname, method: "GET", agent: false, signal,
      rejectUnauthorized: true, checkServerIdentity: (_hostname, certificate) => checkServerIdentity(url.hostname, certificate),
      headers: { Host: url.hostname, "User-Agent": `${CRAWLER_AGENT}/0.1`, Accept: url.pathname.endsWith(".xml") ? "application/xml,text/xml,text/plain" : "text/html,text/plain;q=0.8", "Accept-Encoding": "identity" },
      maxHeaderSize: 16_384,
    }, response => {
      const status = response.statusCode ?? 502;
      const contentType = String(response.headers["content-type"] ?? "").toLowerCase();
      const result = { url: url.href, status, contentType, body: "", location: response.headers.location };
      if ([301, 302, 303, 307, 308].includes(status) || status < 200 || status >= 300) {
        response.destroy();
        finish(undefined, result);
        return;
      }
      if ((response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity") ||
        !/^(text\/html|application\/xhtml\+xml|text\/plain|application\/xml|text\/xml)(?:;|$)/.test(contentType)) {
        finish(new PublicWebError("unsupported"));
        response.destroy();
        return;
      }
      const maximum = 1024 * 1024;
      let bytes = 0;
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > maximum) {
          finish(new PublicWebError("too_large"));
          response.destroy();
        } else chunks.push(chunk);
      });
      response.on("end", () => finish(undefined, { ...result, body: Buffer.concat(chunks).toString("utf8") }));
      response.on("error", () => finish(new PublicWebError("unavailable")));
      response.on("aborted", () => finish(new PublicWebError("unavailable")));
    });
    req.on("error", () => finish(new PublicWebError(signal.aborted ? "timeout" : "unavailable")));
    req.end();
  });
}

export function createPublicTransport(domain: string): PublicTransport {
  let requests = 0;
  return async (initial, { signal, beforeRequest }) => {
    let url = new URL(initial);
    for (let redirects = 0; redirects <= 2; redirects++) {
      signal.throwIfAborted();
      assertPublicUrl(url, domain);
      await beforeRequest?.(url);
      if (++requests > 12) throw new PublicWebError("budget");
      const bounded = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
      const addresses = await validatedAddresses(url.hostname, bounded);
      const response = await pinnedGet(url, addresses[0], bounded);
      if (![301, 302, 303, 307, 308].includes(response.status)) return response;
      if (!response.location || redirects === 2) throw new PublicWebError("blocked");
      url = new URL(response.location, url);
      url.hash = "";
    }
    throw new PublicWebError("blocked");
  };
}
