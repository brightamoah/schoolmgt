import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDay, formatDayShort } from "../shared/utils/dates";

describe("dates on screen", () => {
  it.each(["en", "en-US", "fr", "es"])("are day first in %s", (locale) => {
    expect(formatDay("2026-03-04", locale)).toBe("04/03/2026");
    expect(formatDayShort("2026-03-04", locale)).toBe("04/03");
    expect(formatDate("2026-03-04T12:00:00Z", locale)).toBe("04/03/2026");
    expect(formatDateTime("2026-03-04T12:00:00Z", locale)).toMatch(/^04\/03\/2026\D+\d{2}:\d{2}:\d{2}$/);
  });
});
