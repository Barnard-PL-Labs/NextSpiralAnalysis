// Mean ± sample standard deviation, and the same with the outliers removed.
// With 4 or more values, `trimmed` drops the single highest and lowest value
// and recalculates, as Dr. Pullman asked for the summaries.
export const TRIM_MIN_COUNT = 4;

function meanSdOf(nums) {
  if (!nums.length) return { n: 0, mean: null, sd: null };
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  let sd = nums.length > 1 ? Math.sqrt(nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (nums.length - 1)) : null;
  // Equal values can leave rounding noise (like 2e-16) instead of exactly 0.
  if (sd != null && sd <= 1e-9 * Math.max(1, Math.abs(mean))) sd = 0;
  return { n: nums.length, mean, sd };
}

export function meanSd(values) {
  const nums = (values ?? []).filter((v) => v != null && Number.isFinite(v));
  const all = meanSdOf(nums);
  if (nums.length < TRIM_MIN_COUNT) return { ...all, trimmed: null };
  const sorted = nums.slice().sort((a, b) => a - b);
  return { ...all, trimmed: meanSdOf(sorted.slice(1, -1)) };
}
