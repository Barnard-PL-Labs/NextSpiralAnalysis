"use client";
// The current date and time, kept up to the minute, for the test pages.
import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/dateTime";

export default function DateTimeStamp({ style }) {
  // Set after mounting: the server's clock and time zone are not the viewer's.
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      aria-label="Date and time"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 13,
        color: "#1A1E35",
        background: "rgba(255,255,255,0.85)",
        border: "1px solid #CBD3E8",
        borderRadius: 999,
        padding: "4px 12px",
        minHeight: 26,
        ...style,
      }}
    >
      {now ? formatDateTime(now) : " "}
    </div>
  );
}
