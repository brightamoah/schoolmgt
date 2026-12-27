/**
 * Phone numbers are stored in E.164 (`+233241234567`). People type them the local way
 * (`024 123 4567`, `0244-123-456`), with the international prefix (`00233…`) or without the
 * leading zero, so input is normalised against the school's country (Ghana when unknown).
 */
const CALLING_CODES: Record<string, string> = {
  GH: "233",
  NG: "234",
  CI: "225",
  TG: "228",
  BF: "226",
  BJ: "229",
  SN: "221",
  GM: "220",
  SL: "232",
  LR: "231",
  CM: "237",
  KE: "254",
  UG: "256",
  TZ: "255",
  RW: "250",
  ET: "251",
  ZA: "27",
  ZM: "260",
  ZW: "263",
  EG: "20",
  MA: "212",
  GB: "44",
  IE: "353",
  FR: "33",
  ES: "34",
  DE: "49",
  NL: "31",
  US: "1",
  CA: "1",
  AE: "971",
  IN: "91",
  CN: "86",
};

/** National significant number lengths where they are fixed; used to reject obvious typos. */
const FIXED_LENGTHS: Record<string, number> = {
  233: 9,
  234: 10,
};

/** Countries whose numbers start with a 0 that stays after the country code: `+225 07 …`. */
const KEEPS_FIRST_ZERO = new Set(["CI", "BJ"]);

export const DEFAULT_PHONE_COUNTRY = "GH";

/** Returns the E.164 form of `input`, or `null` when it cannot be a phone number. */
export function normalisePhoneNumber(input: string, country: string | null = DEFAULT_PHONE_COUNTRY): string | null {
  const cleaned = input.trim().replace(/[\s\-().]/g, "");
  if (cleaned.length === 0) return null;

  const countryCode = (country ?? DEFAULT_PHONE_COUNTRY).toUpperCase();
  const callingCode = CALLING_CODES[countryCode];
  let digits: string;

  if (cleaned.startsWith("+")) {
    digits = cleaned.slice(1);
  }
  else if (cleaned.startsWith("00")) {
    digits = cleaned.slice(2);
  }
  else if (cleaned.startsWith("0")) {
    if (!callingCode) return null;
    digits = callingCode + (KEEPS_FIRST_ZERO.has(countryCode)
      ? cleaned
      : cleaned.slice(1));
  }
  else if (callingCode && cleaned.startsWith(callingCode) && cleaned.length > 10) {
    digits = cleaned;
  }
  else if (callingCode) {
    digits = callingCode + cleaned;
  }
  else {
    return null;
  }

  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;

  for (const [code, length] of Object.entries(FIXED_LENGTHS)) {
    if (digits.startsWith(code) && digits.length !== code.length + length) return null;
  }

  return `+${digits}`;
}
