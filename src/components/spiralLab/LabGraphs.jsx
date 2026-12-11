"use client";
// The result page's graphs, drawn from the spiral the lab is showing, so a
// researcher sees them change as they move the settings. The tremor graph is
// left out: it needs the analysis result, which takes 30-60 seconds.
import { useEffect, useMemo, useState } from "react";
import styles from "@/styles/SpiralLab.module.css";
import LineGraph from "@/components/LineGraph";
import { SpeedTimeChart, calculateSpeed } from "@/components/ST";
import SpiralPlot from "@/components/NewTimeTrace";
import { PTChart } from "@/components/PressureTime";
import { PressureVsX } from "@/components/PressureVsX";

// Redraw once the settings rest this long. Five graphs on every slider step
// is too much work for an iPad.
const REDRAW_DELAY_MS = 300;

export default function LabGraphs({ spiral }) {
  const [shown, setShown] = useState(spiral);
  const waiting = Boolean(spiral) && shown !== spiral;

  useEffect(() => {
    if (!spiral) return undefined;
    const id = setTimeout(() => setShown(spiral), REDRAW_DELAY_MS);
    return () => clearTimeout(id);
  }, [spiral]);

  const points = shown?.points;
  const ppi = shown?.cssPpi;
  const speedData = useMemo(() => (points ? calculateSpeed(points, ppi) : []), [points, ppi]);

  // Made once per shown spiral, so a slider step that only changes `spiral`
  // re-renders none of the graphs.
  const graphs = useMemo(() => (points?.length ? graphList(points, ppi, speedData) : null), [points, ppi, speedData]);

  if (!graphs) return null;

  return (
    <section className={styles.card} aria-label="Graphs">
      <div className={styles.sectionTitle}>
        <span>Graphs, as on the result page</span>
        {waiting && <span>Updating…</span>}
      </div>
      {graphs}
      <p className={styles.hint}>The tremor graph needs the analysis result, so it is not shown here.</p>
    </section>
  );
}

function graphList(points, ppi, speedData) {
  const graphs = [
    { label: "Original spiral", content: <LineGraph data={points} devicePpi={ppi} /> },
    { label: "Speed vs time", content: <SpeedTimeChart speedData={speedData} devicePpi={ppi} /> },
    { label: "3D spiral view", content: <SpiralPlot data={points} devicePpi={ppi} /> },
    { label: "Pressure vs time", content: <PTChart data={points} /> },
    {
      label: "Pressure vs X",
      content: <PressureVsX data={points} devicePpi={ppi} bins={60} minPerBin={12} samplePoints={500} splitByQuadrant={false} />,
    },
  ];

  return (
    <div className={styles.graphGrid}>
      {graphs.map(({ label, content }) => (
        <div key={label} className={styles.graphCard}>
          <div className={styles.graphLabel}>{label}</div>
          <div className={styles.graphBox}>{content}</div>
        </div>
      ))}
    </div>
  );
}
