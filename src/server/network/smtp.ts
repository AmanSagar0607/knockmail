import { createConnection, type Socket } from "node:net";
import { connect as tlsConnect, checkServerIdentity } from "node:tls";
import { randomBytes } from "node:crypto";
import type { Duplex } from "node:stream";
import type { MailboxCheck } from "@/lib/verification";
import type { MailDestination } from "../verification/dns";
import { publicMailHostname } from "../verification/schema";
import { isPublicAddress } from "./public-web";

type Reply = { code: number; lines: string[]; enhancedCode?: string };
type ProbeConfig = { helo: string; from: string; requireTLS: boolean };
export type SmtpDependencies = {
  connect?: (destination: { hostname: string; address: string; family: number }, signal: AbortSignal) => Promise<Duplex>;
  upgrade?: (socket: Duplex, hostname: string, signal: AbortSignal) => Promise<Duplex>;
  randomLocalPart?: () => string;
};

// This reader bounds multiline replies, buffers and time spent waiting. Raw server text stays internal.
class Replies {
  private buffer = "";
  private lines: string[] = [];
  private code = 0;
  private bytes = 0;
  private replyBytes = 0;
  private queue: Reply[] = [];
  private waiting?: { resolve: (reply: Reply) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };
  private error?: Error;
  constructor(private stream: Duplex) {
    stream.on("data", this.data);
    stream.on("error", this.fail);
    stream.on("end", this.ended);
    stream.on("close", this.ended);
  }
  private fail = (error: Error) => {
    this.error = error;
    if (this.waiting) { clearTimeout(this.waiting.timer); this.waiting.reject(error); this.waiting = undefined; }
  };
  private ended = () => this.fail(new Error("SMTP connection closed"));
  private data = (chunk: Buffer) => {
    this.bytes += chunk.length;
    this.buffer += chunk.toString("utf8");
    if (this.bytes > 65_536 || this.buffer.length > 8192) { this.fail(new Error("SMTP response budget exceeded")); return; }
    let newline: number;
    while ((newline = this.buffer.indexOf("\n")) >= 0 && !this.error) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, "");
      this.replyBytes += Buffer.byteLength(line) + 2;
      this.buffer = this.buffer.slice(newline + 1);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match || line.length > 1024 || this.replyBytes > 8192 || this.lines.length >= 40 || (this.code && this.code !== Number(match[1]))) {
        this.fail(new Error("Unsupported SMTP reply")); return;
      }
      this.code = Number(match[1]);
      this.lines.push(line);
      if (match[2] === " ") {
        const reply: Reply = { code: this.code, lines: this.lines, enhancedCode: /\b([245]\.\d{1,3}\.\d{1,3})\b/.exec(line)?.[1] };
        this.lines = [];
        this.code = 0;
        this.replyBytes = 0;
        if (this.waiting) {
          clearTimeout(this.waiting.timer);
          this.waiting.resolve(reply);
          this.waiting = undefined;
        } else {
          this.queue.push(reply);
          if (this.queue.length > 2) this.fail(new Error("Unexpected SMTP replies"));
        }
      }
    }
  };
  read() {
    if (this.error) return Promise.reject(this.error);
    if (this.queue.length) return Promise.resolve(this.queue.shift()!);
    return new Promise<Reply>((resolve, reject) => {
      this.waiting = { resolve, reject, timer: setTimeout(() => {
        this.waiting = undefined;
        reject(new Error("SMTP reply timed out"));
      }, 3000) };
    });
  }
  detach() {
    if (this.waiting) { clearTimeout(this.waiting.timer); this.waiting.reject(new Error("SMTP reader closed")); this.waiting = undefined; }
    this.stream.removeListener("data", this.data);
    this.stream.removeListener("error", this.fail);
    this.stream.removeListener("end", this.ended);
    this.stream.removeListener("close", this.ended);
  }
}

async function connectPinned(destination: { address: string; family: number }, signal: AbortSignal): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: destination.address, family: destination.family, port: 25, signal });
    const timer = setTimeout(() => socket.destroy(new Error("SMTP connection timed out")), 2500);
    socket.on("error", () => {}); // Keep teardown errors from becoming unhandled events.
    socket.once("error", error => { clearTimeout(timer); reject(error); });
    socket.once("connect", () => { clearTimeout(timer); resolve(socket); });
  });
}

async function upgradePinned(socket: Duplex, hostname: string, signal: AbortSignal): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const secure = tlsConnect({
      socket: socket as Socket, servername: hostname, rejectUnauthorized: true,
      checkServerIdentity: (_hostname, certificate) => checkServerIdentity(hostname, certificate),
    });
    const abort = () => secure.destroy(new Error("SMTP TLS canceled"));
    const timer = setTimeout(() => secure.destroy(new Error("SMTP TLS timed out")), 3000);
    signal.addEventListener("abort", abort, { once: true });
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); };
    secure.on("error", () => {});
    secure.once("error", error => { cleanup(); reject(error); });
    secure.once("secureConnect", () => { cleanup(); resolve(secure); });
    if (signal.aborted) abort();
  });
}

export async function probeMailbox(email: string, destinations: MailDestination[], config: ProbeConfig, signal: AbortSignal, dependencies: SmtpDependencies = {}): Promise<MailboxCheck> {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  const candidates = destinations.flatMap(destination => destination.addresses
    .slice().sort((a, b) => a.family - b.family).slice(0, 2).map(address => ({ hostname: destination.hostname, ...address }))).slice(0, 2);
  if (!candidates.length || destinations.some(destination => !publicMailHostname(destination.hostname) ||
    destination.addresses.some(item => !isPublicAddress(item.address) || ![4, 6].includes(item.family))) ||
    !/^[!-~]+@[a-z0-9.-]+$/i.test(email) || /[<>\r\n]/.test(email) || email.length > 254 ||
    !publicMailHostname(config.helo) || !/^[!-~]+@[a-z0-9.-]+$/i.test(config.from) || /[<>\r\n]/.test(config.from) || config.from.length > 254) {
    return { status: "unknown", detail: "The mailbox destination or probe configuration is outside supported public-network limits." };
  }
  for (const destination of candidates) {
    if (signal.aborted) break;
    let stream: Duplex | undefined;
    let reader: Replies | undefined;
    let tls = false;
    let envelopeStarted = false;
    const abort = () => stream?.destroy(new Error("SMTP canceled"));
    try {
      stream = await (dependencies.connect ?? connectPinned)(destination, signal);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) throw new Error("SMTP canceled");
      reader = new Replies(stream);
      const command = async (line: string) => {
        signal.throwIfAborted();
        if (!stream || !reader || line.length > 500 || /[\r\n]/.test(line)) throw new Error("Invalid SMTP command");
        stream.write(line + "\r\n");
        return reader.read();
      };
      const outcome = (status: MailboxCheck["status"], detail: string, reply?: Reply): MailboxCheck => ({
        status, detail, server: destination.hostname, tls,
        ...(reply ? { smtpCode: reply.code, ...(reply.enhancedCode ? { enhancedCode: reply.enhancedCode } : {}) } : {}),
      });
      if ((await reader.read()).code !== 220) return outcome("unknown", "The mail server did not provide a usable SMTP greeting.");
      let greeting = await command(`EHLO ${config.helo}`);
      if (greeting.code !== 250) return outcome("unknown", "The mail server did not accept the SMTP greeting.", greeting);
      if (greeting.lines.some(line => /^250[ -]STARTTLS(?:\s|$)/i.test(line))) {
        const start = await command("STARTTLS");
        if (start.code !== 220) return outcome("unknown", "The mail server declined the TLS upgrade.", start);
        reader.detach();
        stream = await (dependencies.upgrade ?? upgradePinned)(stream, destination.hostname, signal);
        reader = new Replies(stream);
        tls = true;
        greeting = await command(`EHLO ${config.helo}`);
        if (greeting.code !== 250) return outcome("unknown", "The mail server did not accept the greeting after TLS.", greeting);
      } else if (config.requireTLS) {
        return outcome("unknown", "The mail server did not advertise STARTTLS. No address was sent because this operator requires TLS.");
      }
      envelopeStarted = true;
      const sender = await command(`MAIL FROM:<${config.from}>`);
      if (sender.code !== 250) return outcome("unknown", "The mail server declined the configured probe sender. This does not establish that the recipient is invalid.", sender);
      const recipient = await command(`RCPT TO:<${email}>`);
      const explicitUnknownUser = (reply: Reply) => reply.code >= 500 && ["5.1.1", "5.1.3"].includes(reply.enhancedCode ?? "");
      if (explicitUnknownUser(recipient)) return outcome("rejected", "The mail server explicitly rejected this recipient address.", recipient);
      if (![250, 251].includes(recipient.code)) return outcome("unknown", "The recipient response was inconclusive. Temporary failures and policy rejections are not mailbox-invalid evidence.", recipient);
      if ((await command("RSET")).code !== 250) return outcome("unknown", "The recipient was accepted, but the server could not begin the accept-all comparison.");
      if ((await command(`MAIL FROM:<${config.from}>`)).code !== 250) return outcome("unknown", "The recipient was accepted, but the accept-all comparison was unavailable.");
      const local = dependencies.randomLocalPart?.() ?? `knockmail-check-${randomBytes(12).toString("hex")}`;
      if (!/^[a-z0-9-]{8,60}$/.test(local) || local.toLowerCase() === email.slice(0, email.lastIndexOf("@")).toLowerCase()) throw new Error("Invalid comparison address");
      const comparison = await command(`RCPT TO:<${local}@${domain}>`);
      if ([250, 251].includes(comparison.code)) return outcome("accept_all", "The server accepted both the requested address and a random comparison address. This mailbox could not be confirmed.", recipient);
      if (explicitUnknownUser(comparison)) return outcome("accepted", "The server accepted this recipient and rejected a random comparison address. This is SMTP recipient acceptance, not proof of ownership or final delivery.", recipient);
      return outcome("unknown", "The recipient was accepted, but the accept-all comparison was inconclusive.", comparison);
    } catch {
      if (envelopeStarted || signal.aborted) return { status: "unknown", detail: "The mailbox check timed out or the connection failed. This does not establish that the address is invalid.", server: destination.hostname, tls };
    } finally {
      signal.removeEventListener("abort", abort);
      reader?.detach();
      if (stream) {
        stream.on("error", () => {});
        if (!stream.destroyed) { stream.write("QUIT\r\n"); stream.destroy(); }
      }
    }
  }
  return { status: "unknown", detail: "No usable public SMTP connection could be established within the probe budget." };
}
