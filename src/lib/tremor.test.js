import { hasRealTremor } from "./tremor";
import { formatDateTime } from "./dateTime";

describe("hasRealTremor", () => {
  it("is false when the amplitude is 0, rounds to 0.0 mm, or is missing", () => {
    expect(hasRealTremor({ "mean amp. (cm)": "0" })).toBe(false);
    expect(hasRealTremor({ "mean amp. (cm)": 0.004 })).toBe(false);
    expect(hasRealTremor({ "mean amp. (cm)": "No Axis" })).toBe(false);
    expect(hasRealTremor({})).toBe(false);
    expect(hasRealTremor(null)).toBe(false);
  });

  it("is true for an amplitude that shows as at least 0.1 mm", () => {
    expect(hasRealTremor({ "mean amp. (cm)": "0.103129" })).toBe(true);
    expect(hasRealTremor({ "mean amp. (cm)": 0.005 })).toBe(true);
  });
});

describe("formatDateTime", () => {
  it("gives the date, time and time zone", () => {
    const text = formatDateTime("2026-12-10T20:42:00Z");
    expect(text).toMatch(/Dec 10, 2026/);
    expect(text).toMatch(/\d{1,2}:\d{2}\s?[AP]M/);
  });

  it("gives nothing for a missing or bad date", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime("not a date")).toBe("");
  });
});
