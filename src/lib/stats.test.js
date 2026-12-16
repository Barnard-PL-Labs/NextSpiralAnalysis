import { describe, it, expect } from "vitest";
import { meanSd } from "./stats";

describe("meanSd", () => {
  it("gives mean and sample SD, skipping missing values", () => {
    const s = meanSd([1, 2, 3, null, NaN]);
    expect(s.n).toBe(3);
    expect(s.mean).toBe(2);
    expect(s.sd).toBe(1);
    expect(s.trimmed).toBeNull();
  });

  it("has no SD for one value and nothing for none", () => {
    expect(meanSd([5])).toMatchObject({ n: 1, mean: 5, sd: null });
    expect(meanSd([])).toMatchObject({ n: 0, mean: null, sd: null });
  });

  it("drops one highest and one lowest value from 4 or more", () => {
    const s = meanSd([10, 1, 2, 3, 100]);
    expect(s.mean).toBe(23.2);
    expect(s.trimmed).toMatchObject({ n: 3, mean: 5 });
    expect(meanSd([1.6775, 1.6775, 1.6775]).sd).toBe(0);
    expect(meanSd([4, 4, 4, 4]).trimmed).toMatchObject({ n: 2, mean: 4, sd: 0 });
  });
});
