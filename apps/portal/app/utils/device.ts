export interface DeviceSummary {
  browser: string;
  os: string;
  icon: string;
}

const BROWSERS: Array<[RegExp, string]> = [
  [/Edg\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: Array<[RegExp, string]> = [
  [/Windows/, "Windows"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Android/, "Android"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/** A short, readable summary of a user agent string; good enough to recognise your own devices. */
export function describeDevice(userAgent: string | null): DeviceSummary {
  const agent = userAgent ?? "";
  const browser = BROWSERS.find(([pattern]) => pattern.test(agent))?.[1] ?? "";
  const os = SYSTEMS.find(([pattern]) => pattern.test(agent))?.[1] ?? "";
  const tablet = /iPad|Tablet/.test(agent);
  const phone = !tablet && /Mobi|iPhone|Android/.test(agent);

  return {
    browser,
    os,
    icon: tablet
      ? "i-lucide-tablet"
      : phone
        ? "i-lucide-smartphone"
        : "i-lucide-monitor",
  };
}
