"use client";
// A batch's results laid out like the Analysis Results page, so it looks
// familiar: Summary (totals and the per-type table) and Charts (one spiral at
// a time, with the result page's numbers and graphs, plus the list of spirals). Researchers only; the batch API checks the superuser
// itself on every request.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import labStyles from "@/styles/SpiralLab.module.css";
import styles from "@/styles/Result.module.css";
import Header from "@/components/Header";
import { useAuth } from "@/lib/authProvider";
import { useSuperuser } from "@/lib/useSuperuser";
import { supabase } from "@/lib/supabaseClient";
import BatchResults from "@/components/spiralLab/BatchResults";
import BatchDrawingCharts, { C, manrope, mono, resultCard } from "@/components/spiralLab/BatchDrawingCharts";
import { jobsFromServerRows, summarizeBatch } from "@/lib/spiralBatch";
import { formatDateTime } from "@/lib/dateTime";
import { formatSig } from "@/lib/stats";

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Your session has ended. Sign in again.");
  return { Authorization: `Bearer ${token}` };
}

async function getJson(url) {
  const res = await fetch(url, { headers: await authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}

export default function BatchReportPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { isSuperuser, loading: checkingAccess } = useSuperuser(user);
  const [status, setStatus] = useState(null);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("charts");
  const [selected, setSelected] = useState(null);
  const [closed, setClosed] = useState(() => new Set());

  useEffect(() => {
    if (!isSuperuser || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await getJson(`/api/batch/${id}`);
        const all = [];
        for (let offset = 0; offset != null; ) {
          const page = await getJson(`/api/batch/${id}/results?full=1&limit=1000&offset=${offset}`);
          all.push(...page.items);
          offset = page.nextOffset;
        }
        if (cancelled) return;
        setStatus(s);
        setRows(all);
        const first = all.find((r) => r.status === "done") || all[0];
        setSelected(first?.serial ?? null);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSuperuser, id]);

  const loadUpload = useCallback(async (serial) => (await getJson(`/api/batch/${id}/results?item=${serial}`)).item, [id]);

  // Each spiral numbered 1, 2, 3… within its type (uploaded files bring their
  // own refs, which repeat across files, so those are not used).
  const items = useMemo(() => {
    const seen = new Map();
    return (rows || []).map((r) => {
      const label = r.label || "Unnamed";
      const copy = (seen.get(label) || 0) + 1;
      seen.set(label, copy);
      return { ...r, label, copy };
    });
  }, [rows]);
  const groups = useMemo(() => {
    const out = [];
    for (const item of items) {
      let g = out.find((x) => x.label === item.label);
      if (!g) out.push((g = { label: item.label, items: [] }));
      g.items.push(item);
    }
    return out;
  }, [items]);
  const summary = useMemo(() => {
    if (!rows) return [];
    const rebuilt = jobsFromServerRows(rows);
    return summarizeBatch(rebuilt.items, rebuilt.jobs);
  }, [rows]);
  const current = items.find((it) => it.serial === selected) || null;

  const toggleGroup = (label) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  if (checkingAccess || !user || !isSuperuser) {
    return (
      <div className={styles.pageWrapper}>
        <Header showVideo={false} />
        <div className={styles.container}>
          <h1 style={{ ...manrope, fontWeight: 800, fontSize: 26, color: C.ink, margin: "0 0 5px" }}>Batch Results</h1>
          <p style={{ fontSize: 13.5, color: C.muted }}>
            {checkingAccess ? "Checking access…" : "This research tool is only open to researcher (superuser) accounts."}
          </p>
        </div>
      </div>
    );
  }

  const done = items.filter((it) => it.status === "done");
  const failedCount = items.filter((it) => it.status === "failed" || it.status === "skipped").length;
  const dosValues = done.map((it) => Number.parseFloat(it.result?.DOS)).filter(Number.isFinite);
  const avgDos = dosValues.length ? dosValues.reduce((a, b) => a + b, 0) / dosValues.length : null;

  const TabBtn = ({ value, label }) => (
    <button
      type="button"
      onClick={() => setTab(value)}
      aria-pressed={tab === value}
      style={{
        ...manrope,
        fontSize: 13,
        fontWeight: 600,
        border: "none",
        borderRadius: 7,
        padding: "7px 0",
        width: 92,
        cursor: "pointer",
        background: tab === value ? C.ink : "transparent",
        color: tab === value ? "#fff" : C.muted,
      }}
    >
      {label}
    </button>
  );

  const Stat = ({ label, value, color = "#fff" }) => (
    <div style={{ flex: 1, minWidth: 120 }}>
      <div style={{ ...mono, fontSize: 11, letterSpacing: "0.14em", color: "#C7D6E6", marginBottom: 8 }}>{label}</div>
      <div style={{ ...manrope, fontWeight: 700, fontSize: 24, color }}>{value}</div>
    </div>
  );

  return (
    <div className={styles.pageWrapper}>
      <Header showVideo={false} />
      <div className={styles.container}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h1 style={{ ...manrope, fontWeight: 800, fontSize: 26, letterSpacing: "-0.02em", color: C.ink, margin: "0 0 5px" }}>Batch Results</h1>
              <p style={{ fontSize: 13.5, color: C.ink, margin: "0 0 4px" }}>
                <strong style={{ fontWeight: 600 }}>{status?.label || "Loading the batch…"}</strong>
              </p>
              {status && (
                <p style={{ fontSize: 13.5, color: C.ink, margin: "0 0 4px" }}>
                  Sent <strong style={{ fontWeight: 600 }}>{formatDateTime(status.createdAt)}</strong>
                  {status.finishedAt ? <> · finished <strong style={{ fontWeight: 600 }}>{formatDateTime(status.finishedAt)}</strong></> : " · still running"}
                </p>
              )}
              {avgDos != null && (
                <p style={{ fontSize: 13.5, color: C.muted, margin: "0 0 18px" }}>
                  Average DOS Score: <strong style={{ color: C.accent, fontWeight: 600 }}>{formatSig(avgDos)}</strong>
                </p>
              )}
            </div>
            <Link href="/spiral-lab#view=batch" style={{ ...manrope, fontSize: 13, fontWeight: 600, color: C.accent, textDecoration: "none", border: `1px solid ${C.line}`, background: C.paper, borderRadius: 9, padding: "8px 14px" }}>
              ← Back to Spiral lab
            </Link>
          </div>
          <div style={{ display: "inline-grid", gridTemplateColumns: "92px 92px", background: C.paper, border: `1px solid ${C.line}`, borderRadius: 10, padding: 2, marginTop: 6 }}>
            <TabBtn value="summary" label="Summary" />
            <TabBtn value="charts" label="Charts" />
          </div>
        </div>

        {error && <p style={{ fontSize: 13.5, color: "#dc2626" }}>{error}</p>}

        {rows && tab === "summary" && (
          <>
            <div style={{ ...resultCard, background: C.ink, border: "none", padding: "22px 26px", marginBottom: 14 }}>
              <div style={{ ...mono, fontSize: 12, letterSpacing: "0.14em", color: "#C7D6E6", marginBottom: 18 }}>BATCH RESULT</div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                <Stat label="TOTAL SPIRALS" value={items.length} />
                <Stat label="COMPLETED" value={`${done.length}/${items.length}`} color="#91C8E0" />
                <Stat label="FAILURES" value={failedCount} color="#8A9EBA" />
                <Stat label="TYPES" value={groups.length} color="#8A9EBA" />
                <Stat label="AVG DOS OVERALL" value={avgDos != null ? formatSig(avgDos) : "N/A"} />
              </div>
            </div>
            <div className={labStyles.labVars}>
              <BatchResults summary={summary} />
            </div>
          </>
        )}

        {rows && tab === "charts" && (
          <div className={labStyles.batchLayout}>
            <aside aria-label="Spirals in this batch" style={{ ...resultCard, overflow: "auto", borderRadius: 14, padding: "14px 14px 10px" }}>
              <div style={{ ...mono, fontSize: 12, letterSpacing: "0.1em", color: C.accent, marginBottom: 10 }}>SPIRALS ({items.length})</div>
              {groups.map((g) => {
                const open = !closed.has(g.label);
                return (
                  <div key={g.label} style={{ marginBottom: 10 }}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleGroup(g.label)}
                      style={{ ...manrope, display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "2px 0", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: C.ink }}
                    >
                      {open ? "▾" : "▸"} {g.label} <span style={{ color: C.muted, fontWeight: 600 }}>({g.items.length})</span>
                    </button>
                    {open && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                        {g.items.map((it) => {
                          const dos = Number.parseFloat(it.result?.DOS);
                          const active = it.serial === selected;
                          const failed = it.status === "failed" || it.status === "skipped";
                          return (
                            <button
                              key={it.serial}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelected(it.serial)}
                              title={`Copy ${it.copy} · L-${it.serial}`}
                              style={{
                                ...manrope,
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "4px 9px",
                                borderRadius: 5,
                                border: "none",
                                cursor: "pointer",
                                background: active ? C.ink : "#F1F3F9",
                                color: active ? "#fff" : failed ? "#991b1b" : C.muted,
                              }}
                            >
                              #{it.copy} · {Number.isFinite(dos) ? dos.toFixed(2) : failed ? "failed" : "…"}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              <p style={{ fontSize: 11, color: C.muted, margin: "4px 0 0" }}>Each button shows the copy number and its DOS.</p>
            </aside>
            <div className={labStyles.batchMain}>
              {current ? (
                <BatchDrawingCharts item={current} loadUpload={loadUpload} />
              ) : (
                <p style={{ fontSize: 13.5, color: C.muted }}>This batch has no spirals.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
