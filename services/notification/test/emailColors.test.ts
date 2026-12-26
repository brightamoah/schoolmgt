import { themePrimaryColorSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { emailColors } from "../src/utils/emailColors";
import { renderMail } from "../src/utils/templates";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [low, high] = [
    luminance(a),
    luminance(b),
  ].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe("email colours", () => {
  it.each(themePrimaryColorSchema.options)("%s stays readable", (color) => {
    const { button, buttonText, link } = emailColors[color];
    expect(contrast(button, buttonText)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(link, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("uses the school's colour for buttons and every link", () => {
    const data = { tenant_name: "Akoma", action_url: "https://akoma.localhost/x", reset_url: "https://akoma.localhost/y" };
    const { html } = renderMail("account_exists", data, "yellow");

    expect(html).toContain("background:#f0b100;color:#1f2328");
    expect(html.match(/color:#a65f00/g)).toHaveLength(2);
    expect(html).not.toContain("#1f6feb");
    expect(renderMail("account_exists", data, "brand").html).toContain("background:#2c6c50;color:#ffffff");
  });
});
