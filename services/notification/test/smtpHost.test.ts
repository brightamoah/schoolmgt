import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublicAddress, requirePublicSmtpHost } from "../src/utils/smtpHost";
import { renderMail } from "../src/utils/templates";

afterEach(() => vi.unstubAllGlobals());

function dnsAnswers(addresses: string[]) {
  vi.stubGlobal("fetch", async (url: string) => {
    const type = url.endsWith("AAAA")
      ? 28
      : 1;
    return Response.json({
      Answer: addresses.filter(ip => ip.includes(":") === (type === 28)).map(data => ({ type, data })),
    });
  });
}

describe("isPublicAddress", () => {
  it.each([
    "8.8.8.8",
    "172.32.0.1",
    "100.63.255.255",
    "2606:4700:4700::1111",
  ])("accepts %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    "10.1.2.3",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "100.64.0.1",
    "239.1.1.1",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "2002:0a00:0001::",
    "2001:db8::1",
  ])("refuses %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe("requirePublicSmtpHost", () => {
  it("accepts a name that leads to public servers only", async () => {
    dnsAnswers(["8.8.8.8", "2606:4700:4700::1111"]);
    await expect(requirePublicSmtpHost("smtp.school.example")).resolves.toBeUndefined();
  });

  it("refuses a name with one private address, or none at all", async () => {
    dnsAnswers(["8.8.8.8", "10.0.0.1"]);
    await expect(requirePublicSmtpHost("smtp.school.example")).rejects.toMatchObject({ statusText: "SMTP_HOST_NOT_PUBLIC" });
    dnsAnswers([]);
    await expect(requirePublicSmtpHost("smtp.school.example")).rejects.toMatchObject({ statusText: "SMTP_HOST_NOT_PUBLIC" });
  });
});

describe("notice email", () => {
  it("keeps the subject on one line and escapes what people typed", () => {
    const mail = renderMail("notice", {
      tenant_name: "Akoma Learning Centre",
      name: "Efua",
      subject: "PTA\r\nBcc: everyone@example.com",
      heading: "PTA meeting",
      message: "<b>Friday</b>\nat 4 pm",
      action_url: "https://akoma.example/family",
    }, "brand");
    expect(mail.subject).toBe("PTA Bcc: everyone@example.com");
    expect(mail.html).toContain("&lt;b&gt;Friday&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Friday</b>");
    expect(mail.text).toContain("at 4 pm");
  });
});
