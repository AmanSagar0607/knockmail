import { Duplex } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { probeMailbox } from "../src/server/network/smtp";
import { runVerification } from "../src/server/verification/engine";

class SmtpFixture extends Duplex {
  commands: string[] = [];
  constructor(private respond: (command: string, index: number) => string | null, greeting = "220 mx.example.org ESMTP\r\n") {
    super();
    this.push(greeting);
  }
  _read() {}
  _write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    const command = chunk.toString().trim();
    this.commands.push(command);
    const reply = this.respond(command, this.commands.length);
    if (reply) queueMicrotask(() => { if (!this.destroyed) this.push(reply); });
    callback();
  }
}
const destination = [{ hostname: "mx.example.org", addresses: [{ address: "8.8.8.8", family: 4 }] }];
const options = { helo: "probe.example.net", from: "postmaster@example.net", requireTLS: true };
function fixture(options: { target?: string; comparison?: string; startTLS?: boolean; sender?: string; malformed?: boolean } = {}) {
  return new SmtpFixture(command => {
    if (command.startsWith("EHLO")) return options.malformed ? "not SMTP\r\n" : options.startTLS === false ? "250 mx.example.org\r\n" : "250-mx.example.org\r\n250 STARTTLS\r\n";
    if (command === "STARTTLS") return "220 Begin TLS\r\n";
    if (command.startsWith("MAIL FROM")) return options.sender ?? "250 2.1.0 Sender accepted\r\n";
    if (command === "RSET") return "250 2.0.0 Reset\r\n";
    if (command === "RCPT TO:<alex@example.org>") return options.target ?? "250 2.1.5 Recipient accepted\r\n";
    if (command.startsWith("RCPT TO")) return options.comparison ?? "550 5.1.1 No such user\r\n";
    return "221 Bye\r\n";
  });
}
const deps = (socket: SmtpFixture) => ({
  connect: vi.fn(async () => socket), upgrade: vi.fn(async () => socket), randomLocalPart: () => "knockmail-comparison-12345",
});
const signal = () => AbortSignal.timeout(3000);

describe("bounded SMTP recipient checks", () => {
  it("checks recipient and accept-all behavior without sending DATA, AUTH, VRFY or a message", async () => {
    const socket = fixture();
    const dependencies = deps(socket);
    const result = await probeMailbox("alex@example.org", destination, options, signal(), dependencies);
    expect(result).toMatchObject({ status: "accepted", tls: true, smtpCode: 250 });
    expect(dependencies.upgrade).toHaveBeenCalledWith(socket, "mx.example.org", expect.any(AbortSignal));
    expect(socket.commands.filter(command => command.startsWith("EHLO"))).toHaveLength(2);
    expect(socket.commands).toContain("RSET");
    expect(socket.commands).toContain("RCPT TO:<knockmail-comparison-12345@example.org>");
    expect(socket.commands.some(command => /^(DATA|AUTH|VRFY|EXPN)\b/.test(command))).toBe(false);
    expect(socket.destroyed).toBe(true);
  });
  it("returns accept-all when the requested and random addresses are accepted", async () => {
    const socket = fixture({ comparison: "250 2.1.5 Recipient accepted\r\n" });
    expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(socket))).status).toBe("accept_all");
  });
  it("only calls explicit recipient-address rejections invalid, preserving policy/greylist uncertainty", async () => {
    for (const [target, status] of [
      ["550 5.1.1 Unknown user\r\n", "rejected"], ["553 5.1.3 Bad recipient address\r\n", "rejected"],
      ["550 5.7.1 Policy rejected\r\n", "unknown"], ["550 Mailbox unavailable\r\n", "unknown"], ["451 4.7.1 Greylisted\r\n", "unknown"], ["421 Try later\r\n", "unknown"],
    ]) {
      const socket = fixture({ target });
      expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(socket))).status, target).toBe(status);
    }
    const sender = fixture({ sender: "550 5.1.1 Sender unknown\r\n" });
    expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(sender))).status).toBe("unknown");
    expect(sender.commands.some(command => command.startsWith("RCPT"))).toBe(false);
  });
  it("never promotes acceptance when the catch-all comparison is inconclusive", async () => {
    for (const comparison of ["451 4.7.1 Try again\r\n", "550 5.7.1 Policy rejected\r\n"]) {
      const socket = fixture({ comparison });
      expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(socket))).status).toBe("unknown");
    }
  });
  it("sends no address without required TLS, and does not fall back after TLS failure", async () => {
    const noTLS = fixture({ startTLS: false });
    expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(noTLS))).status).toBe("unknown");
    expect(noTLS.commands.some(command => command.startsWith("MAIL") || command.startsWith("RCPT"))).toBe(false);
    const brokenTLS = fixture();
    const dependencies = { ...deps(brokenTLS), upgrade: vi.fn(async () => { throw new Error("Certificate validation failed"); }) };
    expect((await probeMailbox("alex@example.org", destination, options, signal(), dependencies)).status).toBe("unknown");
    expect(brokenTLS.commands.some(command => command.startsWith("MAIL"))).toBe(false);
  });
  it("rejects private/mixed destinations and command injection before connecting", async () => {
    const connect = vi.fn();
    for (const addresses of [[{ address: "127.0.0.1", family: 4 }], [...destination[0].addresses, { address: "10.0.0.1", family: 4 }]]) {
      expect((await probeMailbox("alex@example.org", [{ hostname: "mx.example.org", addresses }], options, signal(), { connect })).status).toBe("unknown");
    }
    expect((await probeMailbox("alex@example.org\r\nDATA", destination, options, signal(), { connect })).status).toBe("unknown");
    expect(connect).not.toHaveBeenCalled();
  });
  it("bounds oversized and malformed replies and tears down on cancellation", async () => {
    for (const greeting of ["220 " + "x".repeat(9000) + "\r\n", "220-part one\r\n550 wrong continuation\r\n"]) {
      const socket = new SmtpFixture(() => null, greeting);
      expect((await probeMailbox("alex@example.org", destination, options, signal(), deps(socket))).status).toBe("unknown");
      expect(socket.destroyed).toBe(true);
    }
    const socket = new SmtpFixture(() => null);
    const result = await probeMailbox("alex@example.org", destination, options, AbortSignal.timeout(20), deps(socket));
    expect(result.status).toBe("unknown");
    expect(socket.destroyed).toBe(true);
  });
  it("maps SMTP acceptance/rejection/accept-all to distinct verification results", async () => {
    for (const [settings, status] of [[{}, "verified"], [{ target: "550 5.1.1 Unknown user\r\n" }, "invalid"], [{ comparison: "250 Accepted\r\n" }, "accept_all"]] as const) {
      const socket = fixture(settings);
      const result = await runVerification("alex@example.org", true, { smtpEnabled: true, ...options }, signal(), {
        dns: { mx: async () => [{ exchange: "mx.example.org", priority: 10 }], addresses: async () => destination[0].addresses }, smtp: deps(socket),
      });
      expect(result.verificationStatus).toBe(status);
      expect(result.limitations.some(text => text.includes("ownership"))).toBe(true);
    }
  });
});
