const unitMilliseconds: Readonly<Record<string, number>> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

const durationPattern = /^(\d+)([smhd])$/;

/** Reads the short durations of a check file: `30s` (a pause), `5m`, `2h`, `1d` (a schedule). */
export class DurationParserService {
  /**
   * Reads one duration.
   *
   * @param text - a whole number and one unit: `s`, `m`, `h` or `d`.
   * @returns the duration in milliseconds, or `null` when the text is not a positive duration of that form.
   */
  parse(text: string): number | null {
    const match = durationPattern.exec(text);
    const unit = match?.[2];
    if (match === null || unit === undefined) {
      return null;
    }
    const milliseconds = Number(match[1]) * (unitMilliseconds[unit] ?? 0);
    return milliseconds > 0 ? milliseconds : null;
  }
}
