// Whether an analysis result shows a tremor worth drawing. MATLAB can report
// a tremor axis and frequency with an amplitude of 0 (for example 0°, 0 mm,
// 5 Hz); that is no tremor. The amplitude is shown in mm to one decimal, so
// anything that would show as 0.0 mm counts as none, and so does a missing one.
export function hasRealTremor(result) {
  const cm = Number.parseFloat(result?.["mean amp. (cm)"]);
  if (!Number.isFinite(cm)) return false;
  return Math.abs(cm * 10) >= 0.05;
}
