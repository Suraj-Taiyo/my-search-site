const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

function safeEqual(a, b) {
  const s1 = String(a || "");
  const s2 = String(b || "");
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function checkAuth(request, env) {
  if (!env.ADMIN_KEY) {
    return Response.json(
      { error: "ADMIN_KEY is not configured in Cloudflare." },
      { status: 500, headers: responseHeaders }
    );
  }
  const provided = request.headers.get("x-admin-key") || "";
  if (!provided || !safeEqual(provided, env.ADMIN_KEY)) {
    return Response.json(
      { error: "Invalid admin key." },
      { status: 401, headers: responseHeaders }
    );
  }
  return null;
}

export async function onRequestGet({ request, env }) {
  const authError = checkAuth(request, env);
  if (authError) return authError;

  if (!env.DB) {
    return Response.json(
      { error: "Database is not available." },
      { status: 500, headers: responseHeaders }
    );
  }

  try {
    const pagesRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM pages").first();
    const cacheRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM ai_cache").first();
    const pendingRow = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM submitted_sites WHERE status = 'pending'"
    ).first();

    const { results: pending } = await env.DB.prepare(
      `SELECT id, title, url, snippet, keywords, submitter_ip, created_at
       FROM submitted_sites
       WHERE status = 'pending'
       ORDER BY created_at ASC
       LIMIT 50`
    ).all();

    const { results: activity } = await env.DB.prepare(
      `SELECT ip, count, window_start
       FROM ai_rate_limits
       ORDER BY count DESC, window_start DESC
       LIMIT 20`
    ).all();

    return Response.json(
      {
        stats: {
          pagesCount: pagesRow?.cnt || 0,
          cacheCount: cacheRow?.cnt || 0,
          pendingCount: pendingRow?.cnt || 0,
        },
        pending: pending || [],
        activity: activity || [],
      },
      { headers: responseHeaders }
    );
  } catch (_) {
    return Response.json(
      { error: "Could not load admin data." },
      { status: 500, headers: responseHeaders }
    );
  }
}

export async function onRequestPost({ request, env }) {
  const authError = checkAuth(request, env);
  if (authError) return authError;

  if (!env.DB) {
    return Response.json(
      { error: "Database is not available." },
      { status: 500, headers: responseHeaders }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json(
      { error: "Invalid request data." },
      { status: 400, headers: responseHeaders }
    );
  }

  const id = Number(body?.id);
  const action = String(body?.action || "").toLowerCase();

  if (!Number.isInteger(id) || id <= 0) {
    return Response.json(
      { error: "Invalid submission ID." },
      { status: 400, headers: responseHeaders }
    );
  }

  if (action !== "approve" && action !== "reject") {
    return Response.json(
      { error: "Invalid action." },
      { status: 400, headers: responseHeaders }
    );
  }

  try {
    const existing = await env.DB.prepare(
      "SELECT id, title, url, snippet, keywords FROM submitted_sites WHERE id = ? AND status = 'pending'"
    )
      .bind(id)
      .first();

    if (!existing) {
      return Response.json(
        { error: "Pending submission not found." },
        { status: 404, headers: responseHeaders }
      );
    }

    if (action === "approve") {
      await env.DB.prepare(
        "INSERT INTO pages (title, url, snippet, keywords) VALUES (?, ?, ?, ?)"
      )
        .bind(existing.title, existing.url, existing.snippet, existing.keywords || "")
        .run();

      await env.DB.prepare(
        "UPDATE submitted_sites SET status = 'approved' WHERE id = ?"
      )
        .bind(id)
        .run();

      return Response.json(
        { ok: true, message: `Approved "${existing.title}" — now live in search!` },
        { headers: responseHeaders }
      );
    }

    await env.DB.prepare(
      "UPDATE submitted_sites SET status = 'rejected' WHERE id = ?"
    )
      .bind(id)
      .run();

    return Response.json(
      { ok: true, message: `Rejected "${existing.title}".` },
      { headers: responseHeaders }
    );
  } catch (_) {
    return Response.json(
      { error: "Could not process that action." },
      { status: 500, headers: responseHeaders }
    );
  }
}
