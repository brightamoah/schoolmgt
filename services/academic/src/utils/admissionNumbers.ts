/**
 * Generated admission numbers read `<school code>/<year>/<sequence>`, for example
 * `AKM-PRI/2026/0042`: the format Ghanaian schools already write on admission letters, and readable
 * anywhere. The sequence is padded to four digits and simply grows past 9999.
 */
export function formatAdmissionNumber(institutionCode: string, year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) throw new RangeError("The sequence must be a positive integer.");
  const code = institutionCode.trim().toUpperCase();
  return `${code}/${year}/${String(sequence).padStart(4, "0")}`;
}

/** The admission year is the calendar year of the admission date (`YYYY-MM-DD`). */
export function admissionYear(admissionDate: string): number {
  const year = Number(admissionDate.slice(0, 4));
  if (!Number.isInteger(year) || year < 1900) throw new RangeError("Invalid admission date.");
  return year;
}

/** Attempts before giving up when typed numbers already occupy the generated ones. */
export const ADMISSION_NUMBER_ATTEMPTS = 25;
