
import { useState } from 'react';
import dynamic from 'next/dynamic';

const Plot = dynamic(() => import('react-plotly.js'), {
  ssr: false,
  loading: () => <div>Loading plot...</div>,
  onError: (error) => {
    console.error('Failed to load Plotly:', error);
    return <div>Failed to load plot</div>;
  }
});

// iPad Pro / Air: 264 PPI at devicePixelRatio 2, as in LineGraph.
const DEFAULT_CSS_PPI = 132;

// Ticks with at most two significant digits (4, 0.5, 12, not 4.000).
const axis = (title) => ({
  title: { text: title, font: { size: 11 } },
  tickfont: { size: 10 },
  tickformat: '.2~g',
  nticks: 5,
});

// The 3D view turns when dragged, which on a touch screen means a finger on
// it can't scroll the page. So it starts locked: a clear layer on top takes
// the touch and the page scrolls. "Rotate" (darker while on) lifts the layer;
// pressing it again puts the layer back.
const pill = (active) => ({
  padding: '3px 10px',
  fontSize: 11,
  fontWeight: 700,
  borderRadius: 999,
  border: active ? '2px solid #4f46e5' : '2px solid rgba(79,70,229,0.3)',
  background: active ? '#4f46e5' : 'rgba(79,70,229,0.07)',
  color: active ? 'white' : '#4f46e5',
  cursor: 'pointer',
});

const SpiralPlot = ({ data, devicePpi = DEFAULT_CSS_PPI }) => {
  const [rotating, setRotating] = useState(false);
  if (!data || data.length < 2) return null;

  // Centimeters from the middle of the spiral, as in the Original Spiral
  // chart, so the two pictures line up. Canvas y grows downward while
  // Plotly's y axis grows upward, so y is negated to match what the person
  // actually drew. Time is in seconds from the first point.
  const pxToCm = 2.54 / (Number(devicePpi) > 0 ? Number(devicePpi) : DEFAULT_CSS_PPI);
  const xs = data.map((d) => d.x * pxToCm);
  const ys = data.map((d) => d.y * pxToCm);
  const originX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const originY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const t0 = data[0].t;

  const plotData = [
    {
      x: xs.map((x) => x - originX),
      y: ys.map((y) => -(y - originY)),
      z: data.map((d) => (d.t - t0) / 1000),
      type: 'scatter3d',
      mode: 'lines',
      line: {
        width: 4, // 3D lines draw thinner than 2D ones; 4 matches the 2D graphs
        color: '#1f77b4',
      },
      hovertemplate: 'x: %{x:.1f} cm<br>y: %{y:.1f} cm<br>z: %{z:.1f} s<extra></extra>',
    },
  ];

  const layout = {
    margin: { l: 0, r: 0, b: 0, t: 0 },
    scene: {
      xaxis: axis('x (cm from center)'),
      yaxis: axis('y (cm from center)'),
      zaxis: axis('z (time in s)'),
      // Further back than Plotly's default, so the axis titles fit the card.
      camera: { eye: { x: 1.7, y: 1.7, z: 1.1 } },
      aspectmode: 'manual',
      aspectratio: { x: 1, y: 1, z: 0.8 },
    },
  };

  return (
    <div style={{ width: "100%", display: "flex", justifyContent: "center" }}>
      <div style={{ position: "relative", width: "100%", maxWidth: 400 }}>
        <Plot data={plotData} layout={layout} style={{ width: "100%", height: 300 }} />
        {!rotating && <div aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: 1 }} />}
        <button
          type="button"
          onClick={() => setRotating((r) => !r)}
          aria-pressed={rotating}
          style={{ ...pill(rotating), position: "absolute", top: 4, left: 4, zIndex: 2 }}
        >
          Rotate
        </button>
      </div>
    </div>
  );
};

export default SpiralPlot
