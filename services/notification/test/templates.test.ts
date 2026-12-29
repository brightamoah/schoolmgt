import { describe, expect, it } from "vitest";
import { renderMail } from "../src/utils/templates";

describe("invitation template", () => {
  it("names the inviter and links to the accept page", () => {
    const mail = renderMail("invitation", {
      tenant_name: "Akoma Learning Centre",
      name: "Ama Mensah",
      inviter_name: "Kofi Boateng",
      action_url: "https://akoma.localhost/auth/accept-invite?token=abc",
      expires_in: "7 days",
    }, "brand");

    expect(mail.subject).toContain("Akoma Learning Centre");
    expect(mail.text).toContain("Kofi Boateng invited you");
    expect(mail.text).toContain("https://akoma.localhost/auth/accept-invite?token=abc");
    expect(mail.html).toContain("Accept invitation");
    expect(mail.html).toContain("7 days");
  });

  it("escapes data in the HTML body", () => {
    const mail = renderMail("invitation", {
      tenant_name: "Akoma",
      name: "<script>",
      inviter_name: "\"Eve\" <b>",
      action_url: "https://akoma.localhost/x",
    }, "brand");

    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<b>");
    expect(mail.html).toContain("&lt;script&gt;");
  });

  it("falls back when no inviter is given", () => {
    const mail = renderMail("invitation", { tenant_name: "Akoma", action_url: "https://akoma.localhost/x" }, "brand");
    expect(mail.text).toContain("You have been invited to join Akoma");
  });
});

describe("notice", () => {
  it("escapes the message and has no button without a link", () => {
    const mail = renderMail("notice", { subject: "Hi", message: "Hello <b>" }, "brand");
    expect(mail.html).toContain("Hello &lt;b&gt;");
    expect(renderMail("notice", { subject: "Hi", message: "x", name: "<i>Ama" }, "brand").html).toContain("Hello <strong>&lt;i&gt;Ama</strong>,");
    expect(mail.html).not.toContain("<a href");
  });
});
