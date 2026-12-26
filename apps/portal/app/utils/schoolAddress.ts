import { schoolSlugSchema } from "@athena/contracts";

/** The short name in what someone typed: `akoma`, or the school's whole address. */
export function schoolSlugFrom(typed: string, suffix: string): string | null {
  const host = typed.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#:].*$/, "");
  const { success, data } = schoolSlugSchema.safeParse(host.endsWith(suffix)
    ? host.slice(0, -suffix.length)
    : host);
  return success
    ? data
    : null;
}
