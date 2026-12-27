import type { EducationSystem } from "@athena/contracts";
import { plainText } from "./learnerSheet";

export interface PickerItem {
  label: string;
  value: string;
  icon: string;
  /** What else people may type to find it. */
  keywords: string;
}

/** Codes the browser has a name for that are not a country. */
const notCountries = new Set([
  "EU",
  "EZ",
  "UN",
  "QO",
  "XA",
  "XB",
  "ZZ",
  "AC",
  "CP",
  "CQ",
  "DG",
  "EA",
  "IC",
  "TA",
]);

function regionNames(locale: string): Intl.DisplayNames {
  return new Intl.DisplayNames([locale], { type: "region", fallback: "none" });
}

/** ISO country codes: every pair of letters the browser knows a country name for. */
export const countryCodes: readonly string[] = (() => {
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const names = regionNames("en");
  return letters.flatMap(first => letters.map(second => first + second)).filter(code =>
    !notCountries.has(code)
    && names.of(code)
    // Retired codes keep their country's name: `FX` is France too, but only `FR` is a country now.
    && new Intl.Locale(`und-${code}`).region === code);
})();

function supported(key: "currency" | "timeZone"): string[] {
  return typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf(key)
    : [];
}
export const currencyCodes: readonly string[] = supported("currency");
export const timeZoneNames: readonly string[] = [
  ...new Set([
    "UTC",
    ...supported("timeZone"),
  ]),
];

export function countryName(code: string, locale: string): string {
  return /^[A-Z]{2}$/i.test(code)
    ? regionNames(locale).of(code.toUpperCase()) ?? code.toUpperCase()
    : code;
}

export function currencyName(code: string, locale: string): string {
  return /^[A-Z]{3}$/i.test(code)
    ? new Intl.DisplayNames([locale], { type: "currency" }).of(code.toUpperCase()) ?? code
    : code;
}

export function countryFlag(code: string): string {
  return countryCodes.includes(code.toUpperCase())
    ? `i-circle-flags-${code.toLowerCase()}`
    : "i-lucide-globe";
}

/** A currency starts with its country's code. Shared ones, such as the CFA franc, have no single flag. */
export function currencyFlag(code: string): string {
  if (code === "EUR") return "i-circle-flags-eu";
  return countryCodes.includes(code.slice(0, 2))
    ? countryFlag(code.slice(0, 2))
    : "i-lucide-coins";
}

export function countryItems(locale: string): PickerItem[] {
  return countryCodes
    .map(code => ({
      label: countryName(code, locale),
      value: code,
      icon: countryFlag(code),
      keywords: code,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

export function currencyItems(locale: string): PickerItem[] {
  return currencyCodes.map(code => ({
    label: `${code} · ${currencyName(code, locale)}`,
    value: code,
    icon: currencyFlag(code),
    keywords: countryCodes.includes(code.slice(0, 2))
      ? countryName(code.slice(0, 2), locale)
      : "",
  }));
}

/** Entries that match what is typed. A code typed in full comes first: `GH` is Ghana before Afghanistan. */
export function findPickerItems(items: PickerItem[], term: string): PickerItem[] {
  const plain = plainText(term);
  if (!plain) return items;
  const rank = (item: PickerItem) => {
    if (plainText(item.value) === plain) return 0;
    const label = plainText(item.label);
    if (label.startsWith(plain)) return 1;
    return label.includes(plain) || plainText(item.keywords).includes(plain)
      ? 2
      : 3;
  };
  return items
    .map(item => ({
      item,
      rank: rank(item),
    }))
    .filter(entry => entry.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map(entry => entry.item);
}

/** Regions and states by country. Other countries type their own. */
const regions: Record<string, string[]> = {
  GH: [
    "Ahafo",
    "Ashanti",
    "Bono",
    "Bono East",
    "Central",
    "Eastern",
    "Greater Accra",
    "North East",
    "Northern",
    "Oti",
    "Savannah",
    "Upper East",
    "Upper West",
    "Volta",
    "Western",
    "Western North",
  ],
  NG: [
    "Abia",
    "Abuja (FCT)",
    "Adamawa",
    "Akwa Ibom",
    "Anambra",
    "Bauchi",
    "Bayelsa",
    "Benue",
    "Borno",
    "Cross River",
    "Delta",
    "Ebonyi",
    "Edo",
    "Ekiti",
    "Enugu",
    "Gombe",
    "Imo",
    "Jigawa",
    "Kaduna",
    "Kano",
    "Katsina",
    "Kebbi",
    "Kogi",
    "Kwara",
    "Lagos",
    "Nasarawa",
    "Niger",
    "Ogun",
    "Ondo",
    "Osun",
    "Oyo",
    "Plateau",
    "Rivers",
    "Sokoto",
    "Taraba",
    "Yobe",
    "Zamfara",
  ],
};
export function regionsOf(country: string): string[] {
  return regions[country.toUpperCase()] ?? [];
}

const westAfrica = [
  "Twi",
  "Fante",
  "Ga",
  "Ewe",
  "Dagbani",
  "Dagaare",
  "Gonja",
  "Nzema",
  "Kasem",
  "Hausa",
  "Yoruba",
  "Igbo",
  "Nigerian Pidgin",
];
/** Languages spoken at home: their own names, then the ones that have a name in every language. */
export function languageSuggestions(locale: string): string[] {
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return [
    ...[
      "en",
      "fr",
      "es",
      "ar",
      "pt",
      "sw",
      "wo",
      "bm",
      "ff",
      "ln",
      "rw",
      "am",
      "so",
    ].map((code) => {
      const name = names.of(code) ?? code;
      return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
    }),
    ...westAfrica,
  ].sort((a, b) => a.localeCompare(b, locale));
}

const exams: Record<EducationSystem, string[]> = {
  ghana: [
    "BECE",
    "WASSCE",
    "NVTI",
    "Certificate II",
  ],
  nigeria: [
    "Common Entrance",
    "BECE",
    "WASSCE",
    "NECO",
    "NABTEB",
  ],
  british: [
    "Checkpoint",
    "IGCSE",
    "GCSE",
    "AS Level",
    "A Level",
  ],
  american: ["SAT", "ACT", "AP"],
  ib: ["MYP eAssessment", "IB Diploma"],
  francophone: ["CEPE", "BEPC", "Baccalauréat", "BTS"],
  custom: [],
};
/** Public exams, the school's own system first. */
export function examSuggestions(system: EducationSystem | undefined): string[] {
  return [
    ...new Set([
      ...(system
        ? exams[system]
        : []),
      ...Object.values(exams).flat(),
    ]),
  ];
}

export const awardSuggestions = [
  "WASSCE",
  "Certificate",
  "Certificate I",
  "Certificate II",
  "Diploma",
  "HND",
  "BTS",
  "Licence",
  "BA",
  "BSc",
  "BEd",
  "BBA",
  "BTech",
  "LLB",
  "MBChB",
  "PGDE",
  "MA",
  "MSc",
  "MBA",
  "MPhil",
  "PhD",
];

/** What the school typed before, first, then the usual ones; each once. */
export function mergeSuggestions(own: (string | null | undefined)[], usual: readonly string[] = []): string[] {
  const seen = new Map<string, string>();
  for (const value of [
    ...own.filter(item => item?.trim()).sort((a, b) => a!.localeCompare(b!)),
    ...usual,
  ]) {
    const key = plainText(value!);
    if (!seen.has(key)) seen.set(key, value!.trim());
  }
  return [
    ...seen.values(),
  ];
}

/** The name behind `countries.GH` or `currencies.GHS`; these have no entry in `en.json`. */
export function placeWords(key: string, locale: string): string | undefined {
  const [kind, code] = key.split(".");
  if (kind === "countries" && code) return countryName(code, locale);
  return kind === "currencies" && code
    ? `${code} · ${currencyName(code, locale)}`
    : undefined;
}
