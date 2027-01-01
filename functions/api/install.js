async function ensureTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS app_installs (
        install_id TEXT PRIMARY KEY,
        first_seen INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        version TEXT
      )`
    )
    .run();
}

export async function onRequestPost(context) {
  const db = context.env.DB;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: "DB not bound" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const body = await context.request.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    const version = String(body.version || "unknown").slice(0, 20);

    // Basic UUID / safe token check
    if (id.length < 8 || id.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid id" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    await ensureTable(db);
    const now = Date.now();
    await db
      .prepare(
        `INSERT INTO app_installs (install_id, first_seen, last_seen, version)
         VALUES (?1, ?2, ?2, ?3)
         ON CONFLICT(install_id) DO UPDATE SET last_seen = ?2, version = ?3`
      )
      .bind(id, now, version)
      .run();

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestGet(context) {
  const db = context.env.DB;
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  const adminKey = context.env.ADMIN_KEY || "";

  if (!adminKey || key !== adminKey) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    await ensureTable(db);
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

    const total = await db.prepare("SELECT COUNT(*) AS c FROM app_installs").first();
    const active24h = await db
      .prepare("SELECT COUNT(*) AS c FROM app_installs WHERE last_seen >= ?1")
      .bind(dayAgo)
      .first();
    const active7d = await db
      .prepare("SELECT COUNT(*) AS c FROM app_installs WHERE last_seen >= ?1")
      .bind(weekAgo)
      .first();

    return new Response(
      JSON.stringify({
        ok: true,
        totalInstalls: total?.c || 0,
        activeLast24Hours: active24h?.c || 0,
        activeLast7Days: active7d?.c || 0
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Query failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
