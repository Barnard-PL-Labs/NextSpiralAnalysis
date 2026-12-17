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

// Rounds to a number of significant digits for display, e.g. 0.46667 -> "0.467",
// 7.2381 -> "7.24", -3.0072 -> "-3.01". Dr. Pullman asked for three.
export function formatSig(n, sig = 3) {
  if (n === Infinity) return "∞";
  if (n == null || !Number.isFinite(n)) return "N/A";
  if (n === 0) return "0";
  const r = Number(n.toPrecision(sig));
  const a = Math.abs(r);
  if (a >= 1e6 || a < 0.001) return r.toExponential(sig - 1);
  const decimals = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  return r.toFixed(decimals);
}
