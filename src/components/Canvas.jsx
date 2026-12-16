"use client";
import {
  useRef, useState, useEffect, useImperativeHandle,
  forwardRef, useCallback,
} from "react";

const styles = {
  canvasContainer: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    margin: "0 auto",
    width: "100%",
    position: "relative",
  },
  spiralCanvas: {
    border: "2px solid #c7d2fe",
    backgroundColor: "white",
    cursor: "crosshair",
    touchAction: "none",
    WebkitTouchCallout: "none",
    WebkitUserSelect: "none",
    userSelect: "none",
    display: "block",
    borderRadius: "8px",
    boxShadow: "0 4px 12px rgba(99, 102, 241, 0.12)",
  },
  startHint: {
    position: "absolute",
    top: "16px",
    left: "16px",
    background: "rgba(238, 242, 255, 0.95)",
    border: "1px solid #c7d2fe",
    borderRadius: "6px",
    padding: "5px 12px",
    fontSize: "12px",
    color: "#4338ca",
    pointerEvents: "none",
    boxShadow: "0 1px 4px rgba(99, 102, 241, 0.1)",
    whiteSpace: "nowrap",
    backdropFilter: "blur(4px)",
  },
};

const TARGET_CM = 10;
const getCanvasSize = (devicePpi) => {
  if (typeof window === "undefined") return 500;
  const dpr = window.devicePixelRatio || 1;
  const cssPpi = devicePpi / dpr;
  return Math.round((TARGET_CM / 2.54) * cssPpi);
};

const Canvas = forwardRef(({ setDrawData, devicePpi = 264 }, ref) => {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [localDrawData, setLocalDrawData] = useState([]);
  const [backgroundImage] = useState(null);
  const [canvasSize, setCanvasSize] = useState(() => getCanvasSize(devicePpi));

  const startStampRef = useRef(null);
  const supportsRawUpdateRef = useRef(false);

  const pointBufferRef = useRef([]);
  const renderBufferRef = useRef([]);
  const animationFrameIdRef = useRef(null);

  useEffect(() => {
    const updateCanvasSize = () => setCanvasSize(getCanvasSize(devicePpi));
    updateCanvasSize();
    window.addEventListener("resize", updateCanvasSize);
    return () => window.removeEventListener("resize", updateCanvasSize);
  }, [devicePpi]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctxRef.current = ctx;
    ctx.strokeStyle = "black";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    drawCenterCross(ctx);

    const preventZoom = (e) => { if (e.touches.length > 1) e.preventDefault(); };
    canvas.addEventListener("touchmove", preventZoom, { passive: false });
    return () => canvas.removeEventListener("touchmove", preventZoom);
  }, [canvasSize]);

  const drawCenterCross = (ctx) => {
    if (!ctx) return;
    const { width, height } = ctx.canvas;
    const cx = width / 2, cy = height / 2, s = 10;
    ctx.save();

    // Dashed vertical center line
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.strokeStyle = "#e0e7ff";
    ctx.lineWidth = 1;
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center cross
    ctx.beginPath();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy);
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s);
    ctx.stroke();

    ctx.restore();
  };

  const drawBackgroundImage = (ctx, img) => {
    if (!ctx || !img) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.globalAlpha = 0.1;
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.globalAlpha = 1;
  };

  const getPointerData = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let pressure = 0.5;
    if (event.pointerType === "pen") pressure = event.pressure ?? 0.5;
    else if (event.pointerType === "touch") pressure = event.pressure ?? 0.5;
    return { x, y, pressure };
  };

  const renderLoop = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) {
      animationFrameIdRef.current = requestAnimationFrame(renderLoop);
      return;
    }
    if (renderBufferRef.current.length) {
      for (let i = 0; i < renderBufferRef.current.length; i++) {
        const pt = renderBufferRef.current[i];
        ctx.lineTo(pt.x, pt.y);
      }
      renderBufferRef.current = [];
      ctx.stroke();
    }
    animationFrameIdRef.current = requestAnimationFrame(renderLoop);
  }, []);

  const startDrawing = useCallback((e) => {
    // If a previous stroke exists, clear the visual canvas and buffers before starting a new one
    // but do NOT clear the parent's draw data — that only updates when a stroke completes
    if (localDrawData.length > 0) {
      const ctx = ctxRef.current;
      if (ctx) {
        ctx.clearRect(0, 0, canvasSize, canvasSize);
        drawCenterCross(ctx);
      }
      pointBufferRef.current = [];
      renderBufferRef.current = [];
      setLocalDrawData([]);
    }

    setIsDrawing(true);
    startStampRef.current = e.timeStamp;

    pointBufferRef.current = [];
    renderBufferRef.current = [];

    // Capture the pointer so move/ups stay on the canvas
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const { x, y, pressure } = getPointerData(e);
    const firstPoint = {
      n: 1,
      x: +x.toFixed(4),
      y: +y.toFixed(4),
      p: Math.round((pressure ?? 0.5) * 1000),
      t: 0,
    };
    pointBufferRef.current.push(firstPoint);

    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(x, y);

    if (!animationFrameIdRef.current) {
      animationFrameIdRef.current = requestAnimationFrame(renderLoop);
    }
  }, [localDrawData, renderLoop]);

  // Adds one sample to the drawing. On iPad, getCoalescedEvents() can hand back
  // the same sample twice; a point identical to the one before it (same time,
  // place and pressure) is the same moment, so it is stored once.
  const recordPoint = (x, y, pressure, relT) => {
    const point = {
      n: pointBufferRef.current.length + 1,
      x: +x.toFixed(4),
      y: +y.toFixed(4),
      p: Math.round((pressure ?? 0.5) * 1000),
      t: Math.max(0, Math.round(relT)),
    };
    const last = pointBufferRef.current[pointBufferRef.current.length - 1];
    if (last && last.t === point.t && last.x === point.x && last.y === point.y && last.p === point.p) return;
    pointBufferRef.current.push(point);
    renderBufferRef.current.push({ x, y });
  };

  // Chromium on computers only (not on iPad, where every browser is WebKit):
  // pointerrawupdate fires at the raw device rate, up to about 1000 Hz for a mouse.
  // This handler owns data collection on Chromium and sets supportsRawUpdateRef so that
  // onPointerMove knows to skip data collection (avoiding duplicates).
  const handleRawUpdate = useCallback((event) => {
    if (!isDrawing) return;
    supportsRawUpdateRef.current = true;

    const samples = event.getCoalescedEvents ? event.getCoalescedEvents() : [event];
    for (const e of samples) {
      const { x, y, pressure } = getPointerData(e);
      const relT = startStampRef.current != null ? (e.timeStamp - startStampRef.current) : 0;
      recordPoint(x, y, pressure, relT);
    }
  }, [isDrawing]);

  // Safari, Firefox and all iPad browsers (no pointerrawupdate). On iPad this
  // gives one sample per screen refresh, so about 60 Hz on a 60 Hz screen. On Chromium this is a no-op
  // because supportsRawUpdateRef is true by the time pointermove fires.
  const handlePointerMove = useCallback((event) => {
    if (!isDrawing || supportsRawUpdateRef.current) return;

    const samples = event.getCoalescedEvents ? event.getCoalescedEvents() : [event];
    for (const e of samples) {
      const { x, y, pressure } = getPointerData(e);
      const relT = startStampRef.current != null ? (e.timeStamp - startStampRef.current) : 0;
      recordPoint(x, y, pressure, relT);
    }
  }, [isDrawing]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.addEventListener("pointerrawupdate", handleRawUpdate, { passive: true });
    return () => c.removeEventListener("pointerrawupdate", handleRawUpdate);
  }, [handleRawUpdate]);

  const stopDrawing = useCallback(() => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (animationFrameIdRef.current) {
      cancelAnimationFrame(animationFrameIdRef.current);
      animationFrameIdRef.current = null;
    }
    setDrawData([...pointBufferRef.current]);
    setLocalDrawData([...pointBufferRef.current]);
  }, [isDrawing, setDrawData]);

  const clearCanvas = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    pointBufferRef.current = [];
    renderBufferRef.current = [];
    setLocalDrawData([]);
    setDrawData([]);
    startStampRef.current = null;
    drawCenterCross(ctx);
    if (backgroundImage) drawBackgroundImage(ctx, backgroundImage);
  }, [backgroundImage, setDrawData]);

  useImperativeHandle(ref, () => ({ clearCanvas }));

  return (
    <div style={styles.canvasContainer}>
      <canvas
        ref={canvasRef}
        width={canvasSize}
        height={canvasSize}
        style={{
          ...styles.spiralCanvas,
          width: `${canvasSize}px`,
          height: `${canvasSize}px`,
        }}
        onPointerDown={startDrawing}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrawing}
        onPointerLeave={stopDrawing}
      />
      {localDrawData.length === 0 && (
        <div style={styles.startHint}>Start from the center</div>
      )}
    </div>
  );
});
Canvas.displayName = "Canvas";
export default Canvas;
