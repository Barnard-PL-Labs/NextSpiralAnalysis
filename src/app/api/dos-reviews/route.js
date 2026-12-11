import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isSuperuserEmail } from "@/lib/superusers";
import { generateSpiral, sanitizeSpiralOptions } from "@/lib/syntheticSpiral";

// DOS review for researchers: list drawings with their DOS score, and save
// whether the score should be lower, is acceptable, or should be higher.
// Superusers only. Labels are kept per reviewer, so two researchers can
// disagree. Two kinds of drawing: "client" (made on the test page) and "lab"
// (Spiral lab batch items). See
// supabase/migrations/20261209120000_add_dos_reviews.sql.

const LABELS = ["lower", "acceptable", "higher"];
const SOURCES = ["client", "lab"];
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function reviewer(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { error: NextResponse.json({ error: "Missing Supabase credentials" }, { status: 500 }) };

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return { error: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) };

  const { data, error } = await supabase.auth.getUser(token);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email || !(await isSuperuserEmail(email))) {
    return { error: NextResponse.json({ error: "Not authorized" }, { status: 403 }) };
  }
  return { supabase, email };
}

function intParam(params, key, fallback, min, max) {
  const n = Number.parseInt(params.get(key) ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

// The points to draw each card with. Client drawings: as stored. Lab items:
// drawn again from their recipe, or the points that were uploaded.
async function attachPoints(supabase, source, rows) {
  if (source === "client") {
    const ids = rows.map((r) => r.drawing_id);
    const { data, error } = await supabase.from("drawings").select("id, drawing_data").in("id", ids);
    if (error) throw error;
    const byId = new Map((data || []).map((d) => [d.id, d.drawing_data]));
    return rows.map((r) => ({ row: r, points: byId.get(r.drawing_id) || [], kind: null }));
  }
  const ids = rows.map((r) => r.batch_item_id);
  const { data, error } = await supabase.from("analysis_batch_items").select("id, spec, draw_data, label").in("id", ids);
  if (error) throw error;
  const byId = new Map((data || []).map((i) => [i.id, i]));
  return rows.map((r) => {
    const item = byId.get(r.batch_item_id);
    let points = Array.isArray(item?.draw_data) ? item.draw_data : [];
    if (!points.length && item?.spec) {
      try {
        points = generateSpiral(sanitizeSpiralOptions(item.spec) || {}).points;
      } catch {
        points = [];
      }
    }
    return { row: r, points, kind: item?.label || null };
  });
}

// GET /api/dos-reviews?source=client|lab&tab=toReview|reviewed&serial=123&limit=12&offset=0
export async function GET(req) {
  const { supabase, email, error } = await reviewer(req);
  if (error) return error;

  const params = new URL(req.url).searchParams;
  const source = SOURCES.includes(params.get("source")) ? params.get("source") : "client";
  const reviewed = params.get("tab") === "reviewed";
  const serialText = (params.get("serial") || "").replace(/^[CL]-?/i, "").trim();
  const serial = /^\d{1,15}$/.test(serialText) ? Number(serialText) : null;
  const limit = intParam(params, "limit", DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
  const offset = intParam(params, "offset", 0, 0, 1e9);

  const [queue, counts] = await Promise.all([
    supabase.rpc("dos_review_queue", {
      p_reviewer: email,
      p_source: source,
      p_reviewed: reviewed,
      p_serial: serial,
      p_limit: limit,
      p_offset: offset,
    }),
    supabase.rpc("dos_review_counts", { p_reviewer: email }),
  ]);
  if (queue.error || counts.error) {
    console.error("[dos-reviews] list failed:", (queue.error || counts.error).message);
    return NextResponse.json({ error: "Could not load drawings" }, { status: 500 });
  }

  const rows = queue.data || [];
  let withPoints;
  try {
    withPoints = rows.length ? await attachPoints(supabase, source, rows) : [];
  } catch (err) {
    console.error("[dos-reviews] points failed:", err.message);
    return NextResponse.json({ error: "Could not load drawings" }, { status: 500 });
  }

  const countBySource = Object.fromEntries(SOURCES.map((s) => [s, { toReview: 0, reviewed: 0 }]));
  for (const c of counts.data || []) {
    countBySource[c.source] = { toReview: Number(c.to_review), reviewed: Number(c.reviewed) };
  }

  return NextResponse.json({
    source,
    tab: reviewed ? "reviewed" : "toReview",
    serial,
    offset,
    limit,
    total: Number(rows[0]?.total ?? 0),
    counts: countBySource,
    items: withPoints.map(({ row: r, points, kind }) => ({
      source: r.source,
      serial: Number(r.serial),
      id: r.source === "client" ? r.drawing_id : Number(r.batch_item_id),
      madeAt: r.made_at,
      sessionId: r.session_id,
      hand: r.hand,
      kind,
      dos: r.dos,
      label: r.label,
      points,
    })),
  });
}

// POST /api/dos-reviews  { source, id, label, dos }   label null removes it.
// id is the drawing's uuid for client drawings, the batch item id for lab ones.
export async function POST(req) {
  const { supabase, email, error } = await reviewer(req);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const source = SOURCES.includes(body.source) ? body.source : null;
  const label = body.label ?? null;
  let key = null;
  if (source === "client" && typeof body.id === "string" && UUID.test(body.id)) key = { drawing_id: body.id };
  if (source === "lab" && Number.isSafeInteger(body.id) && body.id > 0) key = { batch_item_id: body.id };
  if (!key) return NextResponse.json({ error: "A valid source and id are required" }, { status: 400 });
  if (label !== null && !LABELS.includes(label)) {
    return NextResponse.json({ error: `label must be one of ${LABELS.join(", ")}, or null` }, { status: 400 });
  }
  const [column, value] = Object.entries(key)[0];

  // Remove any earlier label first: the unique indexes are partial, which an
  // upsert cannot name, so a change of mind is a delete and an insert.
  const { error: deleteError } = await supabase.from("dos_reviews").delete().eq(column, value).eq("reviewer_email", email);
  if (deleteError) {
    console.error("[dos-reviews] clear failed:", deleteError.message);
    return NextResponse.json({ error: "Could not save the label" }, { status: 500 });
  }
  if (label === null) return NextResponse.json({ source, id: body.id, label: null });

  const dos = Number.parseFloat(body.dos);
  const { error: saveError } = await supabase.from("dos_reviews").insert({
    ...key,
    reviewer_email: email,
    label,
    dos_shown: Number.isFinite(dos) ? dos : null,
  });
  if (saveError) {
    console.error("[dos-reviews] save failed:", saveError.message);
    // 23503: the drawing no longer exists.
    const status = saveError.code === "23503" ? 404 : 500;
    return NextResponse.json({ error: status === 404 ? "That drawing no longer exists" : "Could not save the label" }, { status });
  }
  return NextResponse.json({ source, id: body.id, label });
}
