function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function isBlockedHost(hostname) {
  const h = (hostname || "").toLowerCase();
  if (!h || !h.includes(".")) return true;
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  if (h.includes(":")) return true;
  return false;
}

function makeToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "qf-verify=" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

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

function hasAdminAccess(request, env) {
  const key = request.headers.get("x-admin-key") || "";
  return Boolean(env.ADMIN_KEY && key && safeEqual(key, env.ADMIN_KEY));
}
async function fetchWithTimeout(url, ms = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "User-Agent": "QuickFind-Verifier/1.0" },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyOwnership(host, token) {
  // Method 1: /.well-known/quickfind-verify.txt
  try {
    const res = await fetchWithTimeout(`https://${host}/.well-known/quickfind-verify.txt`);
    if (res.ok) {
      const txt = (await res.text()).slice(0, 4096);
      if (txt.includes(token)) return { verified: true, method: "well-known file" };
    }
  } catch {}

  // Method 2: <meta name="quickfind-verify" content="qf-verify=..."> in homepage <head>
  try {
    const res = await fetchWithTimeout(`https://${host}/`);
    if (res.ok) {
      const html = (await res.text()).slice(0, 120000);
      const headEnd = html.toLowerCase().indexOf("</head>");
      const head = headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 20000);
      if (head.includes("quickfind-verify") && head.includes(token)) {
        return { verified: true, method: "meta tag" };
      }
    }
  } catch {}

  return { verified: false, method: null };
}

export async function onRequestGet({ request, env }) {
  if (!hasAdminAccess(request, env)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  const { results } = await env.DB.prepare(
    `SELECT id, url, host, reason, status, created_at, verified_at
     FROM removal_requests
     WHERE status = 'verified_pending'
     ORDER BY verified_at DESC, id DESC
     LIMIT 100`
  ).all();
  return json({ ok: true, requests: results || [] });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const action = String(body.action || "").trim();

  if (action === "start") {
    const rawUrl = String(body.url || "").trim();
    const reason = String(body.reason || "").trim().slice(0, 400);

    let parsed;
    try {
      parsed = new URL(rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl);
    } catch {
      return json({ ok: false, error: "Please enter a valid website URL." }, 400);
    }

    if (parsed.protocol !== "https:" || isBlockedHost(parsed.hostname)) {
      return json({ ok: false, error: "Only public https:// websites are supported." }, 400);
    }

    const host = parsed.hostname.toLowerCase();
    const cleanUrl = `https://${host}`;
    const token = makeToken();

    const result = await env.DB.prepare(
      `INSERT INTO removal_requests (url, host, token, reason, status)
       VALUES (?, ?, ?, ?, 'unverified')`
    )
      .bind(cleanUrl, host, token, reason)
      .run();

    return json({
      ok: true,
      id: result.meta.last_row_id,
      host,
      token,
    });
  }

  if (action === "verify") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return json({ ok: false, error: "Invalid request ID." }, 400);
    }

    const row = await env.DB.prepare(
      `SELECT id, host, token, status FROM removal_requests WHERE id = ?`
    )
      .bind(id)
      .first();

    if (!row) return json({ ok: false, error: "Request not found." }, 404);
    if (row.status === "verified_pending") {
      return json({ ok: true, verified: true, message: "Already verified and sent to admin." });
    }
    if (row.status !== "unverified") {
      return json({ ok: false, error: "This request is already closed." }, 400);
    }

    const check = await verifyOwnership(row.host, row.token);
    if (!check.verified) {
      return json({
        ok: false,
        verified: false,
        error:
          "Verification code not found yet. Make sure the meta tag or /.well-known/quickfind-verify.txt file is live and try again.",
      });
    }

   const bareHost = row.host.replace(/^www\./i, "");
    const del = await env.DB.prepare(
      `DELETE FROM pages
       WHERE lower(url) LIKE ? OR lower(url) LIKE ? OR lower(url) LIKE ? OR lower(url) LIKE ?`
    )
      .bind(
        `https://${bareHost}`,
        `https://${bareHost}/%`,
        `https://www.${bareHost}`,
        `https://www.${bareHost}/%`
      )
      .run();

    await env.DB.prepare(
      `UPDATE removal_requests
       SET status = 'auto_removed', verified_at = datetime('now')
       WHERE id = ?`
    )
      .bind(id)
      .run();

    return json({
      ok: true,
      verified: true,
      method: check.method,
      removedCount: del.meta?.changes || 0,
      message:
        "Ownership verified! Your website has been immediately removed from QuickFind.",
    });
  }

  if (action === "admin_approve" || action === "admin_reject") {
    if (!hasAdminAccess(request, env)) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return json({ ok: false, error: "Invalid request ID." }, 400);
    }

    const row = await env.DB.prepare(
      `SELECT id, host, status FROM removal_requests WHERE id = ?`
    )
      .bind(id)
      .first();
    if (!row) return json({ ok: false, error: "Request not found." }, 404);

    if (action === "admin_approve") {
      const bareHost = row.host.replace(/^www\./i, "");
      const del = await env.DB.prepare(
        `DELETE FROM pages
         WHERE lower(url) LIKE ? OR lower(url) LIKE ? OR lower(url) LIKE ? OR lower(url) LIKE ?`
      )
        .bind(
          `https://${bareHost}`,
          `https://${bareHost}/%`,
          `https://www.${bareHost}`,
          `https://www.${bareHost}/%`
        )
        .run();

      await env.DB.prepare(
        `UPDATE removal_requests SET status = 'removed' WHERE id = ?`
      )
        .bind(id)
        .run();

      return json({
        ok: true,
        removedCount: del.meta?.changes || 0,
        message: "Website removed from QuickFind.",
      });
    }

    await env.DB.prepare(
      `UPDATE removal_requests SET status = 'rejected' WHERE id = ?`
    )
      .bind(id)
      .run();
    return json({ ok: true, message: "Request rejected." });
  }

  return json({ ok: false, error: "Unknown action" }, 400);
}
