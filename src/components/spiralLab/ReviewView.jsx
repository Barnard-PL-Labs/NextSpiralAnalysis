"use client";
// The Review tab: researchers look at drawings and their DOS scores and say
// whether each score should be lower, is acceptable, or should be higher.
//
// Two sections: client drawings (made on the test page) and Spiral lab
// drawings (analyzed in a batch). Each has two tabs: To review and Reviewed.
// A click saves the label at once. Labeled cards stay where they are until the
// list is loaded again, so nothing jumps while someone is working; after that
// they are under Reviewed.
//
// The lab page is already superuser-only; /api/dos-reviews checks again on
// every request.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "@/styles/SpiralLab.module.css";
import PointsThumb from "@/components/spiralLab/PointsThumb";
import { supabase } from "@/lib/supabaseClient";
import { formatDateTime } from "@/lib/dateTime";

const LABELS = [
  { value: "lower", text: "Lower", color: "#2563eb", soft: "#dbeafe" },
  { value: "acceptable", text: "Acceptable", color: "#15803d", soft: "#dcfce7" },
  { value: "higher", text: "Higher", color: "#b45309", soft: "#fef3c7" },
];
const SOURCES = [
  { value: "client", text: "Client drawings", prefix: "C", one: "client drawing", many: "client drawings" },
  { value: "lab", text: "Spiral lab", prefix: "L", one: "Spiral lab drawing", many: "Spiral lab drawings" },
];
// Cards are at least this wide; a page is always ROWS full rows.
const CARD_MIN_PX = 230;
const GAP_PX = 14;
const MAX_COLUMNS = 6;
const ROWS = 3;

const prefixOf = (source) => SOURCES.find((s) => s.value === source).prefix;
export const serialName = (item) => `${prefixOf(item.source)}-${item.serial}`;

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Your session has ended. Sign in again.");
  return { Authorization: `Bearer ${token}` };
}

function formatDos(dos) {
  const n = Number.parseFloat(dos);
  return Number.isFinite(n) ? n.toFixed(2) : "—";
}


// How many cards fit across, from the width the grid has.
function useColumns() {
  const ref = useRef(null);
  const [columns, setColumns] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = (width) => Math.min(MAX_COLUMNS, Math.max(1, Math.floor((width + GAP_PX) / (CARD_MIN_PX + GAP_PX))));
    setColumns(measure(el.clientWidth));
    if (typeof ResizeObserver === "undefined") return undefined;
    let timer = null;
    const obs = new ResizeObserver(([entry]) => {
      clearTimeout(timer);
      // Wait for the resize to settle so the page is not reloaded mid-drag.
      timer = setTimeout(() => setColumns(measure(entry.contentRect.width)), 250);
    });
    obs.observe(el);
    return () => {
      clearTimeout(timer);
      obs.disconnect();
    };
  }, []);
  return [ref, columns];
}

// The test page stores the hand as "L" or "R" (older rows may say "left"/"right").
function handName(hand) {
  const h = String(hand || "").trim().toLowerCase();
  if (h === "l" || h === "left") return "Left hand";
  if (h === "r" || h === "right") return "Right hand";
  return null;
}

function ReviewCard({ item, saving, saved, onLabel }) {
  const details = item.source === "client" ? [handName(item.hand), formatDateTime(item.madeAt)] : [item.kind, formatDateTime(item.madeAt)];
  return (
    <div className={styles.card} style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontWeight: 700,
            fontSize: 14,
            color: "var(--accent)",
            background: "var(--accent-soft)",
            borderRadius: 6,
            padding: "2px 8px",
          }}
          title="Serial number: type it in Find to come back to this drawing"
        >
          {serialName(item)}
        </span>
        <span style={{ fontSize: 12, color: saved ? "var(--good)" : "var(--muted)" }} aria-live="polite">
          {saving ? "Saving…" : saved ? "Saved ✓" : ""}
        </span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", background: "var(--bg)", borderRadius: 10, padding: 8 }}>
        <PointsThumb points={item.points} size={180} />
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div className={styles.factLabel}>DOS</div>
          <div style={{ fontWeight: 800, fontSize: 26, color: "var(--ink)", letterSpacing: "-0.02em" }}>{formatDos(item.dos)}</div>
        </div>
        <div style={{ textAlign: "right", fontSize: 12, color: "var(--muted)", lineHeight: 1.6, minWidth: 0 }}>
          {details.filter(Boolean).map((d) => (
            <div key={d} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {d}
            </div>
          ))}
          {item.sessionId && (
            <Link href={`/result/${item.sessionId}`} target="_blank" style={{ color: "var(--accent)" }}>
              Open result
            </Link>
          )}
        </div>
      </div>
      <div role="group" aria-label={`Should the DOS of ${serialName(item)} be different?`} style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
        {LABELS.map((l) => {
          const chosen = item.label === l.value;
          return (
            <button
              key={l.value}
              type="button"
              className={styles.button}
              aria-pressed={chosen}
              disabled={saving}
              onClick={() => onLabel(item, chosen ? null : l.value)}
              style={{
                padding: "8px 2px",
                fontSize: 12.5,
                borderWidth: 1.5,
                borderColor: chosen ? l.color : undefined,
                background: chosen ? l.soft : undefined,
                color: chosen ? l.color : "var(--ink-soft)",
              }}
            >
              {l.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ReviewView() {
  const [gridRef, columns] = useColumns();
  const pageSize = columns ? columns * ROWS : null;
  const [query, setQuery] = useState({ source: "client", tab: "toReview", serial: null, offset: 0 });
  const [findText, setFindText] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(null);
  const [savedKeys, setSavedKeys] = useState(() => new Set());
  const requestId = useRef(0);

  const load = useCallback(async (q, limit) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ source: q.source, tab: q.tab, offset: String(q.offset), limit: String(limit) });
      if (q.serial != null) params.set("serial", String(q.serial));
      const res = await fetch(`/api/dos-reviews?${params}`, { headers: await authHeaders() });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      if (id !== requestId.current) return;
      // Remember each card's label as loaded, to tell which ones left the
      // list on the server while they stayed on screen.
      setData({ ...body, items: body.items.map((it) => ({ ...it, loadedLabel: it.label })) });
      setSavedKeys(new Set());
    } catch (err) {
      if (id === requestId.current) setError(err.message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pageSize) load(query, pageSize);
  }, [query, pageSize, load]);

  const keyOf = (item) => `${item.source}:${item.id}`;

  const setLabel = async (item, label) => {
    setSaving(keyOf(item));
    setError(null);
    try {
      const res = await fetch("/api/dos-reviews", {
        method: "POST",
        headers: { ...(await authHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ source: item.source, id: item.id, label, dos: item.dos }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setData((prev) => {
        const counts = { ...prev.counts, [item.source]: { ...prev.counts[item.source] } };
        const c = counts[item.source];
        if (!item.label && label) {
          c.toReview -= 1;
          c.reviewed += 1;
        } else if (item.label && !label) {
          c.toReview += 1;
          c.reviewed -= 1;
        }
        return { ...prev, counts, items: prev.items.map((it) => (keyOf(it) === keyOf(item) ? { ...it, label } : it)) };
      });
      setSavedKeys((prev) => new Set(prev).add(keyOf(item)));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  };

  const go = (changes) => {
    setQuery((prev) => ({ ...prev, offset: 0, ...changes }));
    window.scrollTo({ top: 0 });
  };

  const find = (e) => {
    e.preventDefault();
    const text = findText.trim().toUpperCase();
    const match = /^([CL])?-?\s*(\d+)$/.exec(text);
    if (!match) {
      setError("Type a serial number such as C-12 or L-405.");
      return;
    }
    const source = match[1] === "L" ? "lab" : match[1] === "C" ? "client" : query.source;
    go({ source, serial: Number(match[2]) });
  };

  const items = data?.items || [];
  const counts = data?.counts;
  const total = data?.total || 0;
  // Cards that left this list on the server (labeled in To review, cleared in
  // Reviewed) but are still on screen: the next page starts that many earlier.
  const leftList = items.filter((it) => (query.tab === "toReview" ? !it.loadedLabel && it.label : it.loadedLabel && !it.label)).length;
  const offset = data?.offset ?? 0;
  const hasMore = query.serial == null && offset + items.length < total;
  const sourceWords = SOURCES.find((s) => s.value === query.source);

  return (
    <div style={{ maxWidth: 1320, margin: "0 auto" }}>
      <section className={styles.card} style={{ marginBottom: 16 }}>
        <div className={styles.sectionTitle}>
          <span>Review DOS scores</span>
        </div>
        <p className={styles.status} style={{ margin: "0 0 14px", maxWidth: "80ch", lineHeight: 1.6 }}>
          For each drawing, should its DOS score be lower, is it acceptable, or should it be higher? A click saves the label;
          click it again to remove it. Labeled drawings move to Reviewed the next time the list loads. Each drawing has a
          serial number (C- for client drawings, L- for Spiral lab) so you can find it again.
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <div className={styles.segmented} role="group" aria-label="Which drawings">
            {SOURCES.map((s) => (
              <button key={s.value} type="button" aria-pressed={query.source === s.value} onClick={() => go({ source: s.value, tab: "toReview", serial: null })}>
                {s.text}
                {counts ? ` (${counts[s.value].toReview} to review)` : ""}
              </button>
            ))}
          </div>
          <div className={styles.segmented} role="group" aria-label="Show">
            <button type="button" aria-pressed={query.serial == null && query.tab === "toReview"} onClick={() => go({ tab: "toReview", serial: null })}>
              To review{counts ? ` (${counts[query.source].toReview})` : ""}
            </button>
            <button type="button" aria-pressed={query.serial == null && query.tab === "reviewed"} onClick={() => go({ tab: "reviewed", serial: null })}>
              Reviewed{counts ? ` (${counts[query.source].reviewed})` : ""}
            </button>
          </div>
          <form onSubmit={find} style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
            <input
              className={styles.select}
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Find, e.g. C-12"
              aria-label="Find a drawing by serial number"
              style={{ width: 150 }}
            />
            <button type="submit" className={styles.button}>
              Find
            </button>
          </form>
        </div>

        {query.serial != null && (
          <p className={styles.status} style={{ margin: "12px 0 0" }}>
            Showing {prefixOf(query.source)}-{query.serial}.{" "}
            <button type="button" className={styles.button} style={{ padding: "4px 10px" }} onClick={() => go({ serial: null })}>
              Back to the list
            </button>
          </p>
        )}
        {error && <div className={styles.error}>{error}</div>}
      </section>

      <div ref={gridRef}>
        {loading && !data && <p className={styles.status}>Loading drawings…</p>}
        {data && items.length === 0 && (
          <section className={styles.card}>
            <p className={styles.status} style={{ margin: 0 }}>
              {query.serial != null
                ? `No ${sourceWords.one} numbered ${prefixOf(query.source)}-${query.serial} has a DOS score.`
                : query.tab === "toReview"
                  ? `No ${sourceWords.many} left to review.`
                  : `No ${sourceWords.many} reviewed yet.`}
            </p>
          </section>
        )}
        {columns && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gap: GAP_PX,
              opacity: loading ? 0.5 : 1,
            }}
          >
            {items.map((item) => (
              <ReviewCard
                key={keyOf(item)}
                item={item}
                saving={saving === keyOf(item)}
                saved={savedKeys.has(keyOf(item)) && item.label != null}
                onLabel={setLabel}
              />
            ))}
          </div>
        )}
      </div>

      {data && query.serial == null && (offset > 0 || hasMore) && (
        <div className={styles.actions} style={{ justifyContent: "center", alignItems: "center", marginTop: 20 }}>
          <button
            type="button"
            className={styles.button}
            disabled={loading || offset === 0}
            onClick={() => go({ offset: Math.max(0, offset - pageSize) })}
          >
            Previous
          </button>
          <span className={styles.status}>
            {offset + 1}–{offset + items.length} of {total}
          </span>
          <button
            type="button"
            className={styles.button}
            disabled={loading || !hasMore}
            onClick={() => go({ offset: offset + items.length - leftList })}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
