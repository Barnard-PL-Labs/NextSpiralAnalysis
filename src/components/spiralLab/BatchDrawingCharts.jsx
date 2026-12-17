"use client";
// One spiral from a batch, laid out like a drawing on the Analysis Results
// page (same cards, numbers and graphs) so it looks familiar. Generated
// spirals also get the lab's "did the analysis get it right?" table, since
// what was set is known.
import { useEffect, useMemo, useState } from "react";
import labStyles from "@/styles/SpiralLab.module.css";
import AnalysisCard from "@/components/spiralLab/AnalysisCard";
import LineGraph from "@/components/LineGraph";
import { SpeedTimeChart, calculateSpeed } from "@/components/ST";
import SpiralPlot from "@/components/NewTimeTrace";
import { PTChart } from "@/components/PressureTime";
import { PressureVsX } from "@/components/PressureVsX";
import TremorPolarPlot from "@/components/Tremor";
import { DEFAULT_SPIRAL, generateSpiral, sanitizeSpiralOptions } from "@/lib/syntheticSpiral";
import { optionsToSettings } from "@/lib/spiralLab";
import { coerceResult, formatNum, pickCOV, pickSecondOSM, pickTightness } from "@/lib/resultMetrics";
import { formatDateTime } from "@/lib/dateTime";
import { formatSig } from "@/lib/stats";

// The Analysis Results page's palette and type.
export const C = { paper: "#FFFFFF", ink: "#1A1E35", muted: "#8B93A8", line: "#CBD3E8", accent: "#4B5BE0" };
export const mono = { fontFamily: "'IBM Plex Mono', monospace" };
export const manrope = { fontFamily: "'Manrope', sans-serif" };
export const resultCard = {
  background: C.paper,
  border: `1px solid ${C.line}`,
  borderRadius: 20,
  overflow: "hidden",
  boxShadow: "0 1px 0 rgba(0,0,0,0.03), 0 8px 24px -12px rgba(11,27,43,0.1)",
};

// Uploaded drawings are stored the way they were sent to MATLAB (see
// scaleForMatlab in src/lib/spiralPreprocess.js): x and y scaled by
// 200 / cssPpi / 8, with y moved so the first point sits at 150. Undo the
// scaling to get back to screen pixels; where y started does not matter to
// any graph.
function pointsFromUpload(drawData, cssPpi) {
  const scale = 200 / cssPpi / 8;
  return drawData.map((p) => ({ ...p, x: p.x / scale, y: (p.y - 150) / scale }));
}

// The points and screen density to draw an item with, plus what was set.
export function useItemDrawing(item, loadUpload) {
  const synthetic = useMemo(() => {
    if (!item?.spec) return null;
    try {
      const options = { ...DEFAULT_SPIRAL, ...(sanitizeSpiralOptions(item.spec) || {}) };
      const spiral = generateSpiral(options);
      return { points: spiral.points, cssPpi: spiral.cssPpi, truth: spiral.truth, settings: optionsToSettings(options) };
    } catch {
      return null;
    }
  }, [item]);

  const [upload, setUpload] = useState({ serial: null, points: null, error: null });
  useEffect(() => {
    if (!item || item.spec || !loadUpload) return undefined;
    let cancelled = false;
    setUpload({ serial: item.serial, points: null, error: null });
    loadUpload(item.serial)
      .then((row) => {
        if (cancelled) return;
        const ppi = Number(row?.css_ppi) > 0 ? Number(row.css_ppi) : DEFAULT_SPIRAL.cssPpi;
        const points = Array.isArray(row?.draw_data) ? pointsFromUpload(row.draw_data, ppi) : [];
        setUpload({ serial: item.serial, points, cssPpi: ppi, error: null });
      })
      .catch((err) => !cancelled && setUpload({ serial: item.serial, points: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [item, loadUpload]);

  if (synthetic) return { ...synthetic, loading: false, error: null };
  if (!item || upload.serial !== item.serial) return { points: null, loading: true, error: null };
  return { points: upload.points, cssPpi: upload.cssPpi, truth: null, settings: null, loading: !upload.points && !upload.error, error: upload.error };
}

function GraphCard({ label, children }) {
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.95)",
        border: "1px solid rgba(199,210,254,0.5)",
        borderRadius: 14,
        boxShadow: "0 2px 12px rgba(99,102,241,0.06), 0 1px 3px rgba(0,0,0,0.03)",
        padding: "16px 16px 14px",
        display: "flex",
        flexDirection: "column",
        minHeight: 360,
        minWidth: 0,
      }}
    >
      <div style={{ ...mono, fontSize: 13, letterSpacing: "0.04em", color: "#000", fontWeight: 600, marginBottom: 12 }}>{label}</div>
      <div
        style={{
          flex: 1,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(180deg,rgba(248,250,252,0.95),rgba(255,255,255,0.98))",
          border: "1px solid rgba(226,232,240,0.8)",
          borderRadius: 10,
          padding: 8,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function HeaderStat({ label, value }) {
  return (
    <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 1 }}>
      <span style={{ ...mono, fontSize: 11, letterSpacing: "0.08em", color: "#000", textTransform: "uppercase" }}>{label}</span>
      <span style={{ ...manrope, fontSize: 14, fontWeight: 600, color: "#000" }}>{value}</span>
    </div>
  );
}

export default function BatchDrawingCharts({ item, loadUpload }) {
  const drawing = useItemDrawing(item, loadUpload);
  const typed = useMemo(() => coerceResult(item?.result), [item]);
  const speedData = useMemo(
    () => (drawing.points?.length ? calculateSpeed(drawing.points, drawing.cssPpi) : []),
    [drawing.points, drawing.cssPpi]
  );

  if (!item) return null;
  const done = item.status === "done" && typed;
  const failed = item.status === "failed" || item.status === "skipped";
  const value = (pick) => (done ? formatSig(Number.isFinite(pick(typed)) ? pick(typed) : null) : failed ? "Failed" : "Analyzing…");
  const points = drawing.points;

  return (
    <>
      <div style={{ ...resultCard, marginBottom: 12 }}>
        <div style={{ padding: "14px 24px", borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ ...mono, fontSize: 12, letterSpacing: "0.1em", color: C.accent, textTransform: "uppercase" }}>
            {item.label || "Unnamed"} · #{item.copy}
          </span>
          <span style={{ ...mono, fontSize: 12, color: C.muted }}>L-{item.serial}</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 24 }}>
            {item.updated_at && <HeaderStat label="Analyzed" value={formatDateTime(item.updated_at)} />}
            {done && typed["Sampling frequency"] != null && <HeaderStat label="Sampling Rate" value={`${formatNum(typed["Sampling frequency"], 1)} Hz`} />}
          </div>
        </div>
        <div className={labStyles.batchMetrics}>
          {[
            { label: "DOS Score", value: value((r) => r?.DOS) },
            { label: "Tightness", value: value(pickTightness) },
            { label: "2nd Order Smoothness", value: value(pickSecondOSM) },
            { label: "COV of Width", value: value(pickCOV) },
          ].map(({ label, value: v }, i) => (
            <div key={label} style={{ flex: 1, display: "flex", alignItems: "stretch" }}>
              {i > 0 && <div className={labStyles.batchMetricDivider} />}
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14.5, color: "#000", marginBottom: 5 }}>{label}</div>
                <div style={{ ...manrope, fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em", color: failed ? "#991b1b" : C.ink }}>{v}</div>
              </div>
            </div>
          ))}
        </div>
        {failed && item.error && <div style={{ padding: "0 28px 18px", color: "#991b1b", fontSize: 13 }}>{item.error}</div>}
      </div>

      {drawing.error && <p style={{ color: "#991b1b", fontSize: 13.5 }}>Could not load this drawing: {drawing.error}</p>}
      {drawing.loading && <p style={{ color: C.muted, fontSize: 13.5 }}>Loading the drawing…</p>}

      {points?.length > 0 && (
        <div className={labStyles.batchGraphGrid}>
          <GraphCard label="ORIGINAL SPIRAL">
            <LineGraph data={points} devicePpi={drawing.cssPpi} />
          </GraphCard>
          <GraphCard label="SPEED VS TIME">
            <SpeedTimeChart speedData={speedData} devicePpi={drawing.cssPpi} />
          </GraphCard>
          <GraphCard label="3D SPIRAL VIEW">
            <SpiralPlot data={points} devicePpi={drawing.cssPpi} />
          </GraphCard>
          <GraphCard label="PRESSURE VS TIME">
            <PTChart data={points} />
          </GraphCard>
          <GraphCard label="PRESSURE VS X">
            <PressureVsX data={points} devicePpi={drawing.cssPpi} bins={60} minPerBin={12} samplePoints={500} splitByQuadrant={false} />
          </GraphCard>
          <GraphCard label="Tremor frequency, amplitude, and axis direction">
            {done ? <TremorPolarPlot result={item.result} /> : <p style={{ color: C.muted, fontSize: 13 }}>No result yet.</p>}
          </GraphCard>
        </div>
      )}

      {done && drawing.truth && (
        <div className={labStyles.labVars}>
          <AnalysisCard
            analysis={{
              status: "done",
              seconds: (item.duration_ms ?? 0) / 1000,
              result: item.result,
              truth: drawing.truth,
              settings: drawing.settings,
            }}
            stale={false}
            simple={false}
          />
        </div>
      )}
    </>
  );
}
