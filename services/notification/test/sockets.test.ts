import type { AddressInfo, Server } from "node:net";
import { createServer } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { offerSockets } from "../src/dev/sockets";
import { sendSmtpMails } from "../src/utils/mailer";

/** A small mail server on this computer: keeps what it receives and refuses one address. */
const received: string[] = [];
let server: Server;

beforeAll(async () => {
  offerSockets();
  server = createServer((socket) => {
    let message: string | null = null;
    socket.on("error", () => {});
    socket.write("220 test\r\n");
    socket.on("data", (part) => {
      const text = part.toString("utf8");
      if (message !== null) {
        message += text;
        if (!message.endsWith("\r\n.\r\n")) return;
        received.push(message);
        message = null;
        socket.write("250 kept\r\n");
      }
      else if (text.startsWith("EHLO")) {
        socket.write("250-test\r\n250 AUTH PLAIN\r\n");
      }
      else if (text.startsWith("AUTH")) {
        socket.write("235 welcome\r\n");
      }
      else if (text.startsWith("DATA")) {
        message = "";
        socket.write("354 go on\r\n");
      }
      else if (text.startsWith("RCPT") && text.includes("refused@")) {
        socket.write("550 nobody here\r\n");
      }
      else {
        socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
});
afterAll(() => {
  server.close();
});

function config(port: number) {
  return {
    host: "127.0.0.1",
    port,
    secure: false,
    username: "user",
    password: "secret",
    fromName: "Akoma",
    fromEmail: "no-reply@akoma.localhost",
    replyTo: null,
  };
}
function mail(to: string) {
  return {
    to,
    subject: "Your invitation",
    text: "Open the link",
    html: "<p>Open the link</p>",
  };
}

it("sends from Node, and one refused address does not stop the others", async () => {
  const { port } = server.address() as AddressInfo;
  const results = await sendSmtpMails(config(port), [
    mail("ama@akoma.localhost"),
    mail("refused@akoma.localhost"),
    mail("kofi@akoma.localhost"),
  ]);
  expect(results.map(result => result instanceof Error)).toEqual([false, true, false]);
  expect(String(results[1])).toContain("nobody here");
  expect(received).toHaveLength(2);
  expect(received[0]).toContain("Your invitation");
});

it("says so when no mail server answers", async () => {
  await expect(sendSmtpMails(config(1), [
    mail("ama@akoma.localhost"),
  ])).rejects.toThrow(/ECONNREFUSED|closed/);
});
