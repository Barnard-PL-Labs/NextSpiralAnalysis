// Reading the analysis result's numbers the same way on every page that shows
// them (the result page and the Spiral lab batch page).
export const isNoAxis = (v) => typeof v === "string" && /^no axis$/i.test(v.trim());
export const isInf = (v) => typeof v === "string" && /^inf(?:inity)?$/i.test(v.trim());
export const coerceValue = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : (Number.isNaN(v) ? null : Infinity);
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return null;
    if (isNoAxis(s)) return null;
    if (isInf(s)) return Infinity;
    const n = Number(s);
    return Number.isNaN(n) ? null : n;
  }
  return null;
};
export const coerceResult = (obj) => {
  if (!obj || typeof obj !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = coerceValue(v);
  return out;
};
export const avg = (arr) => {
  const vals = arr.filter((n) => n !== null && Number.isFinite(n));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
};
export const formatNum = (n, d = 2) => {
  if (n === null || n === undefined) return "N/A";
  if (n === Infinity) return "∞";
  const a = Math.abs(n);
  if ((a >= 0.001 && a < 1e6) || n === 0) return n.toFixed(d);
  return n.toExponential(2);
};
export const pickTremorHz = (r) => {
  if (!r) return null;
  if (r["Speed Freq"] !== null) return r["Speed Freq"];
  if (r["X Freq"] !== null && r["Y Freq"] !== null) return (r["X Freq"] + r["Y Freq"]) / 2;
  if (r["Ang Sp Freq"] !== null) return r["Ang Sp Freq"];
  return null;
};
export const pickTightness = (r) => {
  if (!r) return null;
  if (r["Tightness"] !== null && r["Tightness"] !== undefined) return r["Tightness"];
  return null;
};
export const pickSecondOSM = (r) => {
  if (!r) return null;
  if (r["2nd order sm"] !== null && r["2nd order sm"] !== undefined) return r["2nd order sm"] - 3;
  return null;
};

export const pickCOV = (r) => {
  if (!r) return null;
  for (const k of ["COV of width", "COV Width", "COV of Width", "Coeff Var Width", "cov_width"]) {
    if (r[k] !== null && r[k] !== undefined) return r[k];
  }
  return null;
};
