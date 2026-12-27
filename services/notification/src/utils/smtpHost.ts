import { HTTPError } from "nitro";
import { z } from "zod";

const RESOLVER = "https://cloudflare-dns.com/dns-query";
const RECORD_TYPES = { A: 1, AAAA: 28 } as const;
const dnsAnswerSchema = z.object({
  Answer: z.array(z.object({
    type: z.number(),
    data: z.string(),
  })).default([]),
});

/** Blocks inside a computer, a company network or a cloud provider, and blocks no server may use. */
const PRIVATE_IPV4: readonly [base: string, bits: number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
];

const toNumber = (ip: string) => ip.split(".").reduce((sum, part) => sum * 256 + Number(part), 0);

/** True for an address on the public internet. Unusual IPv6 forms are refused rather than guessed. */
export function isPublicAddress(ip: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const value = toNumber(ip);
    return !PRIVATE_IPV4.some(([base, bits]) => {
      const size = 2 ** (32 - bits);
      return Math.floor(value / size) === Math.floor(toNumber(base) / size);
    });
  }
  const first = Number.parseInt(ip.split(":")[0] ?? "", 16);
  // Only 2000::/3 is public; 2001:0–1ff, 2001:db8 and 2002 wrap or stand for other addresses.
  if (!(first >= 0x2000 && first <= 0x3FFF) || first === 0x2002) return false;
  const second = Number.parseInt(ip.split(":")[1] || "0", 16);
  return !(first === 0x2001 && (second < 0x200 || second === 0xDB8));
}

async function resolve(host: string, type: keyof typeof RECORD_TYPES): Promise<string[]> {
  const response = await fetch(`${RESOLVER}?name=${encodeURIComponent(host)}&type=${type}`, {
    headers: { accept: "application/dns-json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`DNS answered ${response.status}.`);
  const { Answer } = dnsAnswerSchema.parse(await response.json());
  return Answer.filter(item => item.type === RECORD_TYPES[type]).map(item => item.data);
}

/**
 * A school's mail server must be on the public internet: its name may look public and still point
 * inside. Checked when the settings are saved and again before every connection.
 */
export async function requirePublicSmtpHost(host: string): Promise<void> {
  let addresses: string[];
  try {
    addresses = (await Promise.all([
      resolve(host, "A"),
      resolve(host, "AAAA"),
    ])).flat();
  }
  catch (error) {
    console.error("[notification] SMTP host lookup failed", error);
    throw new HTTPError({
      status: 503,
      statusText: "SMTP_HOST_LOOKUP_FAILED",
      message: "The mail server's address could not be checked. Try again in a moment.",
    });
  }
  if (addresses.length > 0 && addresses.every(isPublicAddress)) return;
  throw new HTTPError({
    status: 400,
    statusText: "SMTP_HOST_NOT_PUBLIC",
    message: "This mail server name does not lead to a public server. Check the spelling.",
  });
}
