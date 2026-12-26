import { z } from "zod";

/** SVG is excluded on purpose: it can carry scripts. */
export const imageContentTypeSchema = z.enum(["image/png", "image/jpeg", "image/webp"]);

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

/** Where an image lives in the private bucket. Never send one to a browser. */
export function imageRefSchema(folder: string) {
  return z.string().regex(new RegExp(`^r2://files/tenants/${UUID}/${folder}/${UUID}\\.(?:png|jpg|webp)$`));
}
