import { Duplex } from "node:stream";
import { beforeEach, expect, it, vi } from "vitest";
import { probeMailbox } from "../src/server/network/smtp";

const captured = vi.hoisted(() => ({ connections: [] as Record<string, unknown>[], tls: [] as Record<string, unknown>[], failTLS: false }));
class Transport extends Duplex {
  commands: string[] = [];
  constructor() { super(); this.push("220 mx.example.org Ready\r\n"); }
  _read() {}
  _write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    const command = chunk.toString().trim();
    this.commands.push(command);
    const reply = command.startsWith("EHLO") ? "250-mx.example.org\r\n250 STARTTLS\r\n"
      : command === "STARTTLS" ? "220 Begin TLS\r\n"
        : command.startsWith("RCPT TO:<knockmail-") ? "550 5.1.1 No user\r\n"
          : command === "QUIT" ? "221 Bye\r\n" : "250 OK\r\n";
    queueMicrotask(() => { if (!this.destroyed) this.push(reply); });
    callback();
  }
}
vi.mock("node:net", async original => ({
  ...await original<typeof import("node:net")>(),
  createConnection: (options: Record<string, unknown>) => {
    captured.connections.push(options);
    const stream = new Transport();
    queueMicrotask(() => stream.emit("connect"));
    return stream;
  },
}));
vi.mock("node:tls", async original => ({
  ...await original<typeof import("node:tls")>(),
  connect: (options: Record<string, unknown>) => {
    captured.tls.push(options);
    const stream = options.socket as Transport;
    queueMicrotask(() => stream.emit(captured.failTLS ? "error" : "secureConnect", ...(captured.failTLS ? [new Error("Certificate rejected")] : [])));
    return stream;
  },
}));
beforeEach(() => { captured.connections.length = 0; captured.tls.length = 0; captured.failTLS = false; });
const destinations = [{ hostname: "mx.example.org", addresses: [{ address: "8.8.8.8", family: 4 }] }];
const config = { helo: "probe.example.net", from: "postmaster@example.net", requireTLS: true };

it("uses a validated numeric IP on port 25 and retains the MX hostname for mandatory certificate checks", async () => {
  const result = await probeMailbox("alex@example.org", destinations, config, AbortSignal.timeout(2000));
  expect(result.status).toBe("accepted");
  expect(captured.connections[0]).toMatchObject({ host: "8.8.8.8", port: 25, family: 4 });
  expect(captured.tls[0]).toMatchObject({ servername: "mx.example.org", rejectUnauthorized: true });
  expect(captured.tls[0].checkServerIdentity).toBeTypeOf("function");
});
it("returns unknown and sends no recipient after a certificate failure", async () => {
  captured.failTLS = true;
  const result = await probeMailbox("alex@example.org", destinations, config, AbortSignal.timeout(2000));
  expect(result.status).toBe("unknown");
  const stream = captured.tls[0].socket as Transport;
  expect(stream.commands.some(command => command.startsWith("RCPT") || command.startsWith("MAIL"))).toBe(false);
  expect(stream.destroyed).toBe(true);
});
